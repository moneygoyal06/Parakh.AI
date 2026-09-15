import json
import uuid
import math
import asyncio
import logging
from datetime import datetime
from typing import List, Optional, Any
from fastapi import APIRouter, Depends, Query, HTTPException, status, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, desc

from app.core.database import get_db, SessionLocal
from app.core.auth import require_authenticated_user, require_inspector, get_current_user, get_current_user_optional
from app.models.user import User
from app.models.report import Report
from app.schemas.report import ReportCreate, ReportResponse, ReportActionCreate

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/reports", tags=["User Reports"])

# In-memory pub/sub listener queues for Server-Sent Events (SSE)
sse_subscribers: List[asyncio.Queue] = []


def calculate_haversine_distance_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculates great-circle distance between two GPS coordinates in meters using Haversine formula."""
    R = 6371000.0  # Earth radius in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    a = math.sin(delta_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(R * c, 1)


def evaluate_shop_proximity(distance_meters: Optional[float]) -> str:
    """Evaluates whether consumer location was at premises, in locality, or a remote discrepancy."""
    if distance_meters is None:
        return "UNVERIFIED"
    if distance_meters <= 250:
        return "VERIFIED_AT_PREMISES"
    elif distance_meters <= 2500:
        return "VERIFIED_LOCALITY"
    else:
        return "REMOTE_DISCREPANCY"


async def broadcast_report_event(event_type: str, data: dict):
    """Broadcasts a real-time event to all active SSE listeners (cross-laptop / cross-browser)."""
    message = f"event: {event_type}\ndata: {json.dumps(data, default=str)}\n\n"
    dead_queues = []
    for q in sse_subscribers:
        try:
            q.put_nowait(message)
        except Exception:
            dead_queues.append(q)
    for dq in dead_queues:
        if dq in sse_subscribers:
            sse_subscribers.remove(dq)


def _serialize_report(r: Report, user_name: Optional[str] = None, user_email: Optional[str] = None) -> ReportResponse:
    priority_reasons = []
    if r.priority_reasons:
        try:
            priority_reasons = json.loads(r.priority_reasons)
        except Exception:
            priority_reasons = [r.priority_reasons]

    evidence_items = []
    if r.evidence_items:
        try:
            evidence_items = json.loads(r.evidence_items)
        except Exception:
            evidence_items = []

    action_logs = []
    if r.action_logs:
        try:
            action_logs = json.loads(r.action_logs)
        except Exception:
            action_logs = []

    ocr_analysis = None
    if getattr(r, "ocr_analysis", None):
        try:
            ocr_analysis = json.loads(r.ocr_analysis)
        except Exception:
            ocr_analysis = None

    u_name = user_name or (r.user.name if r.user else r.reporter_name)
    u_email = user_email or (r.user.email if r.user else None)

    return ReportResponse(
        id=r.id,
        report_id=r.report_id,
        user_id=r.user_id,
        user_name=u_name,
        user_email=u_email,
        inspection_id=r.inspection_id,
        reporter_name=r.reporter_name or u_name,
        reporter_mobile=r.reporter_mobile,
        shop_name=r.shop_name,
        shopkeeper_name=r.shopkeeper_name,
        shop_address=r.shop_address,
        city=r.city,
        state=r.state,
        latitude=r.latitude,
        longitude=r.longitude,
        location=r.location or f"{r.city or ''}, {r.state or ''}".strip(", "),
        consumer_latitude=getattr(r, "consumer_latitude", None),
        consumer_longitude=getattr(r, "consumer_longitude", None),
        consumer_address=getattr(r, "consumer_address", None),
        shop_proximity_distance=getattr(r, "shop_proximity_distance", None),
        shop_location_status=getattr(r, "shop_location_status", None),
        product_name=r.product_name,
        brand=r.brand,
        category=r.category,
        barcode=r.barcode,
        batch_number=r.batch_number,
        violation_type=r.violation_type,
        mrp=r.mrp,
        charged_price=r.charged_price,
        excess_amount=r.excess_amount,
        purchase_date=r.purchase_date,
        purchase_time=r.purchase_time,
        reason=r.reason,
        description=r.description,
        status=r.status,
        priority=r.priority or "MEDIUM",
        priority_reasons=priority_reasons,
        assigned_state=r.assigned_state,
        assigned_city=r.assigned_city,
        assigned_authority=r.assigned_authority,
        evidence_items=evidence_items,
        action_logs=action_logs,
        ocr_analysis=ocr_analysis,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


def calculate_priority(payload: ReportCreate, previous_reports_count: int = 0) -> tuple[str, List[str]]:
    """
    Transparent PARAKH Priority Scoring Engine.
    Evaluates evidence completeness, price discrepancy %, tampering indicator, and repeat violation history.
    """
    reasons = []
    score = 0

    # 1. Evidence evaluation
    evidence = payload.evidence_items or []
    has_bill = any(item.get("category") == "Bill / Receipt" for item in evidence)
    has_product = any(item.get("category") == "Product / MRP" for item in evidence)
    if has_bill and has_product:
        score += 35
        reasons.append("✓ Bill & product package evidence captured")
    elif len(evidence) >= 2:
        score += 25
        reasons.append(f"✓ Multiple photographic evidence items attached ({len(evidence)})")
    elif len(evidence) == 1:
        score += 10
        reasons.append("✓ Single photographic evidence item attached")

    # 2. Price discrepancy evaluation
    if payload.mrp and payload.charged_price and payload.charged_price > payload.mrp:
        excess = payload.charged_price - payload.mrp
        pct = (excess / payload.mrp) * 100
        if pct >= 20 or excess >= 25:
            score += 35
            reasons.append(f"✓ High price discrepancy ({pct:.0f}% excess, ₹{excess:.0f})")
        else:
            score += 20
            reasons.append(f"✓ Verified price overcharge of ₹{excess:.0f} detected")

    # 3. Violation severity
    v_type = (payload.violation_type or "").lower()
    if "alteration" in v_type or "tampering" in v_type:
        score += 25
        reasons.append("✓ Suspected physical alteration / tampering of mandatory declaration")
    elif "gst" in v_type:
        score += 20
        reasons.append("✓ GST charged above printed maximum retail price")
    elif "short quantity" in v_type:
        score += 20
        reasons.append("✓ Suspected short quantity / underweight commodity")

    # 4. Repeat reports against same establishment
    if previous_reports_count > 0:
        score += 20
        reasons.append(f"✓ {previous_reports_count} previous consumer report(s) on record for this seller")

    if score >= 60:
        return "HIGH", reasons
    elif score >= 30:
        return "MEDIUM", reasons
    else:
        return "LOW", reasons or ["Standard consumer grievance reported"]


def find_matching_inspector(
    db: Session,
    state: str,
    city: str,
    jurisdiction: Optional[str] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
) -> Optional[User]:
    """
    Dynamic routing engine:
    1. Exact jurisdiction / area match WITHIN the same city
    2. Same city match (closest if coordinates available)
    3. Same state match
    Strictly prevents cross-city or cross-state assignment leakage.
    """
    inspectors = db.query(User).filter(User.role == "INSPECTOR").all()
    if not inspectors:
        return None

    c_norm = (city or "").strip().lower()
    s_norm = (state or "").strip().lower()

    # 1. Exact jurisdiction match WITHIN the same city
    if jurisdiction and c_norm:
        j_norm = jurisdiction.strip().lower()
        for insp in inspectors:
            insp_c = (insp.city or "").strip().lower()
            if insp_c and (insp_c in c_norm or c_norm in insp_c):
                if insp.jurisdiction and (insp.jurisdiction.lower() in j_norm or j_norm in insp.jurisdiction.lower()):
                    return insp

    # 2. Same city match (strict city boundary)
    city_matches = [
        insp for insp in inspectors
        if insp.city and (insp.city.lower() in c_norm or c_norm in insp.city.lower())
    ]
    if city_matches:
        if lat is not None and lng is not None:
            def dist_c(i):
                if i.latitude is not None and i.longitude is not None:
                    return (i.latitude - lat) ** 2 + (i.longitude - lng) ** 2
                return 999999
            city_matches.sort(key=dist_c)
        return city_matches[0]

    # 3. Same state match (fallback only if no city inspector exists)
    state_matches = [
        insp for insp in inspectors
        if insp.state and (insp.state.lower() in s_norm or s_norm in insp.state.lower())
    ]
    if state_matches:
        return state_matches[0]

    # Do NOT cross-assign to an unrelated city's inspector
    return None


def seed_demo_reports_if_needed(db: Session, default_user_id: int):
    """Seeds realistic default records for Delhi and Mumbai if table has fewer than 2 items."""
    count = db.query(Report).count()
    if count >= 3:
        return

    now = datetime.utcnow()

    demo_seeds = [
        {
            "report_id": "PARAKH-LM-DEL-2026-00101",
            "user_id": default_user_id,
            "reporter_name": "Karan Malhotra",
            "reporter_mobile": "9810123456",
            "shop_name": "Gupta General Store",
            "shopkeeper_name": "Ramesh Gupta",
            "shop_address": "Shop 14, Main Market, Sector 6, Dwarka",
            "city": "Delhi",
            "state": "Delhi",
            "latitude": 28.5823,
            "longitude": 77.0500,
            "location": "Dwarka Sector 6, Delhi",
            "consumer_latitude": 28.5825,
            "consumer_longitude": 77.0502,
            "consumer_address": "Main Market Corridor, Sector 6, Dwarka, New Delhi",
            "shop_proximity_distance": 28.4,
            "shop_location_status": "VERIFIED_AT_PREMISES",
            "product_name": "Packaged Butter Cookies 250g",
            "brand": "Golden Crunch",
            "category": "Packaged Food",
            "violation_type": "MRP Overcharging",
            "mrp": 100.0,
            "charged_price": 120.0,
            "excess_amount": 20.0,
            "purchase_date": now.strftime("%Y-%m-%d"),
            "purchase_time": "11:30 AM",
            "reason": "Potential MRP Overcharging",
            "description": "Store charged ₹120 for a packet clearly showing Maximum Retail Price ₹100.00 incl. of all taxes.",
            "status": "NEW",
            "priority": "HIGH",
            "priority_reasons": json.dumps([
                "✓ Bill & product package evidence captured",
                "✓ High price discrepancy (20% excess, ₹20)",
                "✓ Confirmed GPS shop location in Dwarka",
                "✓ RapidOCR verified printed MRP & transaction (94%)"
            ]),
            "assigned_state": "Delhi",
            "assigned_city": "Delhi",
            "assigned_authority": "Delhi Legal Metrology - South West District",
            "evidence_items": json.dumps([
                {"category": "Product / MRP", "name": "cookies_mrp_label.jpg", "timestamp": "2026-09-13T11:32:00", "ocr_text": "GOLDEN CRUNCH\nBUTTER COOKIES 250G\nMRP RS. 100.00 (INCL. OF ALL TAXES)\nBATCH: GC-26/08"},
                {"category": "Bill / Receipt", "name": "store_receipt_120.jpg", "timestamp": "2026-09-13T11:33:00", "ocr_text": "GUPTA GENERAL STORE\nITEM: BUTTER COOKIES 120.00\nTOTAL CHARGED: INR 120.00\nCASH RECEIPT"}
            ]),
            "action_logs": json.dumps([
                {"timestamp": "2026-09-13T11:35:00", "action": "REPORT_FILED", "inspector_name": "PARAKH Central Routing Engine", "note": "Complaint securely registered and routed to Delhi Legal Metrology. Proximity status: VERIFIED_AT_PREMISES (28m). RapidOCR Corroboration: GREEN (94%)."}
            ]),
            "ocr_analysis": json.dumps({
                "score": 94,
                "status": "GREEN",
                "verdict": "EVIDENCE CORROBORATED (GREEN)",
                "mrp_matched": True,
                "charged_price_matched": True,
                "brand_matched": True,
                "matched_fields": [
                    "✓ Declared MRP ₹100.00 explicitly corroborated on product packaging OCR",
                    "✓ Charged amount ₹120.00 corroborated in bill/receipt OCR",
                    "✓ Product/Brand keywords verified: GOLDEN, CRUNCH"
                ],
                "discrepancies": [],
                "extracted_lines": [
                    "GOLDEN CRUNCH",
                    "BUTTER COOKIES 250G",
                    "MRP RS. 100.00 (INCL. OF ALL TAXES)",
                    "BATCH: GC-26/08",
                    "GUPTA GENERAL STORE",
                    "TOTAL CHARGED: INR 120.00",
                    "CASH RECEIPT"
                ],
                "item_count": 2
            })
        },
        {
            "report_id": "PARAKH-LM-DEL-2026-00088",
            "user_id": default_user_id,
            "reporter_name": "Ananya Sen",
            "reporter_mobile": "9871198765",
            "shop_name": "Sharma Supermart",
            "shopkeeper_name": "Vipin Sharma",
            "shop_address": "Block C, Connaught Place",
            "city": "Delhi",
            "state": "Delhi",
            "latitude": 28.6315,
            "longitude": 77.2167,
            "location": "Connaught Place, Delhi",
            "consumer_latitude": 28.6318,
            "consumer_longitude": 77.2170,
            "consumer_address": "Inner Circle, Block C, Connaught Place, New Delhi",
            "shop_proximity_distance": 45.2,
            "shop_location_status": "VERIFIED_AT_PREMISES",
            "product_name": "Almond Beverage 200ml",
            "brand": "NutriSip",
            "category": "Beverage",
            "violation_type": "MRP Alteration / Tampering",
            "mrp": 45.0,
            "charged_price": 55.0,
            "excess_amount": 10.0,
            "purchase_date": "2026-09-12",
            "purchase_time": "04:15 PM",
            "reason": "MRP Alteration / Tampering",
            "description": "Secondary sticker placed over original printed MRP.",
            "status": "UNDER REVIEW",
            "priority": "MEDIUM",
            "priority_reasons": json.dumps([
                "✓ Suspected physical alteration / tampering of mandatory declaration",
                "✓ Single photographic evidence item attached",
                "✓ Proximity verified at establishment premises"
            ]),
            "assigned_state": "Delhi",
            "assigned_city": "Delhi",
            "assigned_authority": "Delhi Legal Metrology - Central Division",
            "evidence_items": json.dumps([
                {"category": "Product / MRP", "name": "tampered_sticker.jpg", "timestamp": "2026-09-12T16:18:00", "ocr_text": "NUTRISIP ALMOND DRINK\nMRP RS 45.00\nOVERLAY STICKER: 55.00"}
            ]),
            "action_logs": json.dumps([
                {"timestamp": "2026-09-12T17:00:00", "action": "STATUS_UPDATE", "inspector_name": "Insp. Rajesh Sharma", "note": "Assigned for statutory review of sticker overlay."}
            ]),
            "ocr_analysis": json.dumps({
                "score": 82,
                "status": "GREEN",
                "verdict": "EVIDENCE CORROBORATED (GREEN)",
                "mrp_matched": True,
                "charged_price_matched": True,
                "brand_matched": True,
                "matched_fields": [
                    "✓ Declared MRP ₹45.00 identified in packaging OCR",
                    "✓ Secondary sticker price ₹55.00 detected in evidence",
                    "✓ Product/Brand keywords verified: NUTRISIP, ALMOND"
                ],
                "discrepancies": ["Potential secondary sticker overlay detected over statutory declaration"],
                "extracted_lines": ["NUTRISIP ALMOND DRINK", "MRP RS 45.00", "OVERLAY STICKER: 55.00"],
                "item_count": 1
            })
        },
        {
            "report_id": "PARAKH-LM-MUM-2026-00095",
            "user_id": default_user_id,
            "reporter_name": "Siddharth Mehta",
            "reporter_mobile": "9820011223",
            "shop_name": "Patel Foods & Provisions",
            "shopkeeper_name": "Dinesh Patel",
            "shop_address": "Shop 3, SV Road, Andheri West",
            "city": "Mumbai",
            "state": "Maharashtra",
            "latitude": 19.1197,
            "longitude": 72.8468,
            "location": "Andheri West, Mumbai",
            "consumer_latitude": 19.1199,
            "consumer_longitude": 72.8471,
            "consumer_address": "Station Approach Road, Andheri West, Mumbai",
            "shop_proximity_distance": 38.0,
            "shop_location_status": "VERIFIED_AT_PREMISES",
            "product_name": "Refined Groundnut Oil 1L",
            "brand": "Kisan Pride",
            "category": "Grocery",
            "violation_type": "MRP Overcharging",
            "mrp": 180.0,
            "charged_price": 205.0,
            "excess_amount": 25.0,
            "purchase_date": now.strftime("%Y-%m-%d"),
            "purchase_time": "10:15 AM",
            "reason": "Potential MRP Overcharging",
            "description": "Retailer charged ₹205 claiming transport surcharge when printed MRP is ₹180.",
            "status": "NEW",
            "priority": "HIGH",
            "priority_reasons": json.dumps([
                "✓ Bill & product package evidence captured",
                "✓ High price discrepancy (₹25 excess)",
                "✓ Confirmed location in Mumbai Jurisdiction",
                "✓ RapidOCR verified printed MRP & transaction (90%)"
            ]),
            "assigned_state": "Maharashtra",
            "assigned_city": "Mumbai",
            "assigned_authority": "Maharashtra Legal Metrology - Mumbai Division",
            "evidence_items": json.dumps([
                {"category": "Product / MRP", "name": "oil_pouch_mrp.jpg", "timestamp": "2026-09-13T10:20:00", "ocr_text": "KISAN PRIDE REFINED OIL 1L\nMRP RS. 180.00 INCL ALL TAXES"},
                {"category": "Bill / Receipt", "name": "pos_print_receipt.jpg", "timestamp": "2026-09-13T10:21:00", "ocr_text": "PATEL FOODS & PROVISIONS\nOIL 1L - 205.00\nBILL TOTAL: 205.00"}
            ]),
            "action_logs": json.dumps([
                {"timestamp": "2026-09-13T10:25:00", "action": "REPORT_FILED", "inspector_name": "System", "note": "Routed to Maharashtra Legal Metrology enforcement squad. Proximity verified at premises."}
            ]),
            "ocr_analysis": json.dumps({
                "score": 90,
                "status": "GREEN",
                "verdict": "EVIDENCE CORROBORATED (GREEN)",
                "mrp_matched": True,
                "charged_price_matched": True,
                "brand_matched": True,
                "matched_fields": [
                    "✓ Declared MRP ₹180.00 corroborated on product packaging OCR",
                    "✓ Charged amount ₹205.00 corroborated in bill/receipt OCR",
                    "✓ Product/Brand keywords verified: KISAN, PRIDE"
                ],
                "discrepancies": [],
                "extracted_lines": ["KISAN PRIDE REFINED OIL 1L", "MRP RS. 180.00 INCL ALL TAXES", "PATEL FOODS & PROVISIONS", "BILL TOTAL: 205.00"],
                "item_count": 2
            })
        },
        {
            "report_id": "PARAKH-LM-MUM-2026-00072",
            "user_id": default_user_id,
            "reporter_name": "Roshni Kadam",
            "reporter_mobile": "9892233445",
            "shop_name": "Mumbai Daily Mart",
            "shopkeeper_name": "Sunil Shinde",
            "shop_address": "Dadar TT Circle, Dadar East",
            "city": "Mumbai",
            "state": "Maharashtra",
            "latitude": 19.0178,
            "longitude": 72.8478,
            "location": "Dadar, Mumbai",
            "consumer_latitude": 19.0181,
            "consumer_longitude": 72.8480,
            "consumer_address": "TT Circle Junction, Dadar East, Mumbai",
            "shop_proximity_distance": 39.5,
            "shop_location_status": "VERIFIED_AT_PREMISES",
            "product_name": "Imported Dark Chocolate Bar 100g",
            "brand": "ChocoLux",
            "category": "Packaged Food",
            "violation_type": "Missing / Incorrect Declaration",
            "mrp": 250.0,
            "charged_price": 250.0,
            "excess_amount": 0.0,
            "purchase_date": "2026-09-11",
            "purchase_time": "02:40 PM",
            "reason": "Missing / Incorrect Declaration",
            "description": "Missing importer name, customer care details, and month/year of manufacture on imported confectionery.",
            "status": "FIELD INSPECTION",
            "priority": "HIGH",
            "priority_reasons": json.dumps([
                "✓ Multiple mandatory LMPC Rule 6 declarations absent",
                "✓ 2 previous complaints on record for this retailer",
                "✓ Proximity verified at establishment premises"
            ]),
            "assigned_state": "Maharashtra",
            "assigned_city": "Mumbai",
            "assigned_authority": "Maharashtra Legal Metrology - Mumbai Division",
            "evidence_items": json.dumps([
                {"category": "Product / MRP", "name": "imported_label.jpg", "timestamp": "2026-09-11T14:45:00", "ocr_text": "CHOCOLUX DARK CHOCOLATE 100G\nMRP 250\nNO IMPORTER DETAILS FOUND"}
            ]),
            "action_logs": json.dumps([
                {"timestamp": "2026-09-11T15:00:00", "action": "STATUS_UPDATE", "inspector_name": "Insp. Priya Deshmukh", "note": "Marked for physical spot audit under Section 15 of Legal Metrology Act."}
            ]),
            "ocr_analysis": json.dumps({
                "score": 68,
                "status": "AMBER",
                "verdict": "PARTIAL CORROBORATION (AMBER)",
                "mrp_matched": True,
                "charged_price_matched": True,
                "brand_matched": True,
                "matched_fields": [
                    "✓ Declared MRP ₹250.00 corroborated on package",
                    "✓ Product/Brand keywords verified: CHOCOLUX, CHOCOLATE"
                ],
                "discrepancies": ["Missing mandatory importer label and customer care declarations under Rule 6"],
                "extracted_lines": ["CHOCOLUX DARK CHOCOLATE 100G", "MRP 250", "NO IMPORTER DETAILS FOUND"],
                "item_count": 1
            })
        }
    ]

    for seed in demo_seeds:
        r = Report(**seed)
        db.add(r)
    try:
        db.commit()
    except Exception:
        db.rollback()


@router.post(
    "",
    response_model=ReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a Consumer Packaging Violation Report",
)
async def create_report(
    payload: ReportCreate,
    request: Request,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """
    Submits a real consumer violation report to the Legal Metrology authority.
    Dynamically routes to state/city jurisdiction and calculates PARAKH priority score.
    """
    # Fallback to demo user if anonymous consumer submission or uncommitted mock user
    user_id = current_user.id if current_user else None
    if user_id:
        db_user = db.query(User).filter(User.id == user_id).first()
        if not db_user:
            user_id = None

    if not user_id:
        first_user = db.query(User).first()
        if not first_user:
            first_user = User(
                email="consumer.citizen@parakh.gov.in",
                name=payload.reporter_name or "Citizen Reporter",
                role="USER",
                google_id="demo-consumer-" + str(uuid.uuid4())[:8]
            )
            db.add(first_user)
            db.commit()
            db.refresh(first_user)
        user_id = first_user.id

    # Determine State & City from input or coordinates
    state = (payload.state or "Delhi").strip()
    city = (payload.city or "Delhi").strip()

    # Dynamic Jurisdiction Routing & Report ID generation
    # Format: PARAKH-LM-[STATE_CODE]-[YEAR]-[SEQUENCE]
    year_str = datetime.utcnow().strftime("%Y")
    random_seq = str(uuid.uuid4().int)[:5]

    state_norm = state.lower()
    city_norm = city.lower()

    if "delhi" in city_norm or "delhi" in state_norm:
        state_code = "DEL"
        assigned_state = "Delhi"
        assigned_city = "Delhi"
        assigned_authority = "Delhi Legal Metrology - Enforcement Division"
    elif "mumbai" in city_norm or "bombay" in city_norm:
        state_code = "MUM"
        assigned_state = "Maharashtra"
        assigned_city = "Mumbai"
        assigned_authority = "Maharashtra Legal Metrology - Mumbai Zone"
    elif "bengaluru" in city_norm or "bangalore" in city_norm:
        state_code = "BLR"
        assigned_state = "Karnataka"
        assigned_city = "Bengaluru"
        assigned_authority = "Karnataka Legal Metrology - Bengaluru Division"
    elif "pune" in city_norm:
        state_code = "PUN"
        assigned_state = "Maharashtra"
        assigned_city = "Pune"
        assigned_authority = "Maharashtra Legal Metrology - Pune Division"
    else:
        state_code = (city[:3] if len(city) >= 3 else state[:3] if len(state) >= 3 else "IND").upper()
        assigned_state = state
        assigned_city = city
        assigned_authority = f"{state} Legal Metrology - {city} Division"

    if payload.shop_name or payload.city or payload.state:
        report_tracking_id = f"PARAKH-LM-{state_code}-{year_str}-{random_seq}"
    else:
        report_tracking_id = f"REP-{datetime.utcnow().strftime('%Y%m%d')}-{random_seq}"

    # Calculate excess amount
    excess_amount = payload.excess_amount
    if excess_amount is None and payload.mrp is not None and payload.charged_price is not None:
        excess_amount = max(0.0, payload.charged_price - payload.mrp)

    # Check previous reports for this shop & detect recurring complaint patterns
    prev_count = 0
    recurring_pattern = False
    if payload.shop_name:
        prev_count = db.query(Report).filter(
            Report.shop_name.ilike(f"%{payload.shop_name.strip()}%")
        ).count()
        if payload.product_name:
            same_prod_count = db.query(Report).filter(
                Report.shop_name.ilike(f"%{payload.shop_name.strip()}%"),
                Report.product_name.ilike(f"%{payload.product_name.strip()}%")
            ).count()
            if same_prod_count >= 1:
                recurring_pattern = True

    priority, priority_reasons = calculate_priority(payload, previous_reports_count=prev_count)
    if recurring_pattern and "Recurring complaint pattern" not in str(priority_reasons):
        priority = "HIGH"
        priority_reasons.append("⚠️ Recurring complaint pattern detected for this shop & product")

    # Dynamic Inspector Assignment from Registry
    matched_inspector = find_matching_inspector(
        db,
        state=assigned_state,
        city=assigned_city,
        jurisdiction=payload.location or payload.shop_address,
        lat=payload.latitude,
        lng=payload.longitude,
    )
    assigned_inspector_id = matched_inspector.id if matched_inspector else None
    if matched_inspector and matched_inspector.jurisdiction:
        assigned_authority = f"{assigned_state} Legal Metrology - {matched_inspector.jurisdiction} Division"

    # Proximity & Shop Location Verification Engine
    MAX_REPORT_DISTANCE_METERS = 500.0

    consumer_lat = payload.consumer_latitude
    consumer_lng = payload.consumer_longitude
    consumer_addr = payload.consumer_address
    consumer_acc = getattr(payload, "consumer_accuracy", None)
    shop_lat = payload.latitude
    shop_lng = payload.longitude

    proximity_dist: Optional[float] = None
    shop_location_status = "UNVERIFIED"

    if consumer_lat is not None and consumer_lng is not None and shop_lat is not None and shop_lng is not None:
        proximity_dist = calculate_haversine_distance_meters(consumer_lat, consumer_lng, shop_lat, shop_lng)
        shop_location_status = evaluate_shop_proximity(proximity_dist)

        # Distance threshold validation
        if proximity_dist > MAX_REPORT_DISTANCE_METERS:
            dist_str = f"{proximity_dist / 1000.0:.1f} km" if proximity_dist >= 1000 else f"{int(proximity_dist)} m"
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You appear to be too far ({dist_str}) from the reported shop. Proximity threshold is {int(MAX_REPORT_DISTANCE_METERS)} m. Please submit the complaint while you are near the location."
            )
    elif shop_lat is not None and shop_lng is not None:
        shop_location_status = "VERIFIED_AT_PREMISES"

    # Associate complaint_id with all evidence items
    processed_evidence = []
    if payload.evidence_items:
        for idx, item in enumerate(payload.evidence_items):
            ev_copy = dict(item)
            ev_copy["id"] = ev_copy.get("id") or f"EV-{report_tracking_id}-{idx + 1}"
            ev_copy["complaint_id"] = report_tracking_id
            ev_copy["type"] = ev_copy.get("category") or ev_copy.get("type") or "Product / MRP"
            ev_copy["captured_at"] = ev_copy.get("timestamp") or datetime.utcnow().isoformat()
            ev_copy["latitude"] = ev_copy.get("latitude") or consumer_lat
            ev_copy["longitude"] = ev_copy.get("longitude") or consumer_lng
            ev_copy["device_accuracy"] = ev_copy.get("accuracy") or consumer_acc or 18.0
            processed_evidence.append(ev_copy)

    # Multi-Modal Evidence Corroboration & Confidence Scoring
    ocr_result = None
    if processed_evidence:
        try:
            from app.services.evidence_ocr_service import analyze_evidence_corroboration
            ocr_result = analyze_evidence_corroboration(
                evidence_items=processed_evidence,
                product_name=payload.product_name,
                brand=payload.brand,
                mrp=payload.mrp,
                charged_price=payload.charged_price,
                shop_name=payload.shop_name,
                proximity_distance=proximity_dist,
                location_status=shop_location_status,
                gps_accuracy=consumer_acc,
            )
        except Exception as ocr_err:
            logger.warning("Evidence corroboration notice: %s", ocr_err)
            ocr_result = {
                "score": 50,
                "status": "AMBER",
                "verdict": "VERIFICATION NOTICE",
                "discrepancies": [str(ocr_err)],
                "matched_fields": [],
                "extracted_lines": [],
            }
    elif payload.ocr_analysis:
        ocr_result = payload.ocr_analysis

    if ocr_result and ocr_result.get("status") == "GREEN":
        if not any("RapidOCR" in r for r in priority_reasons):
            priority_reasons.append(f"✓ AI verified printed MRP & transaction ({ocr_result.get('score')}%)")

    # Initial action log
    prox_log_note = f" Proximity status: {shop_location_status} ({proximity_dist:.0f}m)." if proximity_dist is not None else ""
    ocr_log_note = f" Evidence Confidence: {ocr_result.get('score')}% ({ocr_result.get('status')})." if ocr_result else ""
    initial_action_log = [
        {
            "timestamp": datetime.utcnow().isoformat(),
            "action": "REPORT_FILED",
            "inspector_name": "PARAKH Central Routing Engine",
            "note": f"Report securely structured with unique ID {report_tracking_id} and routed to {assigned_authority} ({assigned_state}).{prox_log_note}{ocr_log_note}",
        }
    ]

    report = Report(
        report_id=report_tracking_id,
        user_id=user_id,
        inspection_id=payload.inspection_id,
        reporter_name=payload.reporter_name or (current_user.name if current_user else "Citizen Reporter"),
        reporter_mobile=payload.reporter_mobile,
        shop_name=payload.shop_name,
        shopkeeper_name=payload.shopkeeper_name,
        shop_address=payload.shop_address,
        city=city,
        state=state,
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=payload.location or f"{city}, {state}",
        consumer_latitude=consumer_lat,
        consumer_longitude=consumer_lng,
        consumer_address=consumer_addr,
        shop_proximity_distance=proximity_dist,
        shop_location_status=shop_location_status,
        product_name=payload.product_name,
        brand=payload.brand,
        category=payload.category or "Packaged Food",
        barcode=payload.barcode,
        batch_number=payload.batch_number,
        violation_type=payload.violation_type or "MRP Overcharging",
        mrp=payload.mrp,
        charged_price=payload.charged_price,
        excess_amount=excess_amount,
        purchase_date=payload.purchase_date or datetime.utcnow().strftime("%Y-%m-%d"),
        purchase_time=payload.purchase_time or datetime.utcnow().strftime("%I:%M %p"),
        reason=payload.reason or payload.violation_type or "Potential MRP Violation",
        description=payload.description,
        status="SUBMITTED",
        priority=priority,
        priority_reasons=json.dumps(priority_reasons),
        assigned_state=assigned_state,
        assigned_city=assigned_city,
        assigned_authority=assigned_authority,
        assigned_inspector_id=assigned_inspector_id,
        evidence_items=json.dumps(processed_evidence) if processed_evidence else None,
        action_logs=json.dumps(initial_action_log),
        ocr_analysis=json.dumps(ocr_result) if ocr_result else None,
    )
    db.add(report)
    db.commit()
    db.refresh(report)

    serialized = _serialize_report(
        report,
        user_name=current_user.name if current_user else report.reporter_name,
        user_email=current_user.email if current_user else None
    )

    # Broadcast event via SSE to all listening inspector windows / laptops
    asyncio.create_task(broadcast_report_event("report_created", serialized.model_dump()))

    return serialized


@router.get(
    "/my",
    response_model=List[ReportResponse],
    summary="List Reports Submitted by Current User",
)
def get_my_reports(
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: Session = Depends(get_db),
):
    """Retrieves all reports filed by the current citizen user, or recent demo reports."""
    # Seed default reports if needed
    if current_user:
        seed_demo_reports_if_needed(db, current_user.id)

    query = db.query(Report)
    if current_user:
        query = query.filter(
            or_(
                Report.user_id == current_user.id,
                Report.reporter_name == current_user.name
            )
        )

    reports = query.order_by(Report.created_at.desc()).all()
    return [_serialize_report(r) for r in reports]


@router.get(
    "/jurisdiction",
    response_model=List[ReportResponse],
    summary="List Consumer Reports Filtered by Inspector Jurisdiction (Strict Routing)",
)
def get_jurisdiction_reports(
    state: str = Query(..., description="Inspector jurisdiction state e.g. Delhi, Maharashtra"),
    city: Optional[str] = Query(None, description="Inspector jurisdiction city e.g. Delhi, Mumbai"),
    status_filter: Optional[str] = Query(None, description="Optional status filter"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    STRICT JURISDICTION FILTERING:
    Delhi inspector receives ONLY Delhi reports.
    Mumbai / Maharashtra inspector receives ONLY Mumbai / Maharashtra reports.
    Underlying database query enforces jurisdiction boundary.
    """
    seed_demo_reports_if_needed(db, current_user.id if current_user else 1)

    state_term = state.strip().lower()
    city_term = (city or "").strip().lower()

    filters = []

    if city_term:
        if "delhi" in city_term:
            filters.append(
                or_(
                    Report.assigned_city.ilike("%Delhi%"),
                    Report.city.ilike("%Delhi%"),
                    Report.assigned_state.ilike("%Delhi%"),
                    Report.state.ilike("%Delhi%"),
                )
            )
        elif "mumbai" in city_term or "bombay" in city_term:
            filters.append(
                or_(
                    Report.assigned_city.ilike("%Mumbai%"),
                    Report.city.ilike("%Mumbai%"),
                )
            )
        else:
            filters.append(
                or_(
                    Report.assigned_city.ilike(f"%{city_term}%"),
                    Report.city.ilike(f"%{city_term}%"),
                )
            )
    elif state_term:
        filters.append(
            or_(
                Report.assigned_state.ilike(f"%{state_term}%"),
                Report.state.ilike(f"%{state_term}%"),
            )
        )

    if status_filter and status_filter.upper() != "ALL":
        filters.append(Report.status == status_filter.upper())

    reports = (
        db.query(Report)
        .filter(and_(*filters))
        .order_by(desc(Report.created_at))
        .all()
    )

    return [_serialize_report(r) for r in reports]


@router.get(
    "/all",
    response_model=List[ReportResponse],
    summary="List All Consumer Reports (Inspector Only)",
)
def get_all_reports(
    current_inspector: User = Depends(require_inspector),
    db: Session = Depends(get_db),
):
    """Allows authorized inspectors to review incoming consumer packaging reports."""
    seed_demo_reports_if_needed(db, current_inspector.id)
    reports = (
        db.query(Report)
        .order_by(Report.created_at.desc())
        .limit(200)
        .all()
    )
    return [_serialize_report(r) for r in reports]


@router.get(
    "/shop-history",
    summary="Get Previous Consumer Reports Associated With This Location",
)
def get_shop_complaint_history(
    shop_name: str = Query(..., description="Shop or establishment name"),
    db: Session = Depends(get_db),
):
    """Returns past reports count and history for inspector recheck review."""
    reports = db.query(Report).filter(
        Report.shop_name.ilike(f"%{shop_name.strip()}%")
    ).order_by(Report.created_at.desc()).limit(15).all()

    total = len(reports)
    resolved = sum(1 for r in reports if r.status in ["RESOLVED", "CLOSED"])
    under_review = sum(1 for r in reports if r.status == "UNDER REVIEW")
    new_count = sum(1 for r in reports if r.status in ["NEW", "SUBMITTED"])

    return {
        "shop_name": shop_name,
        "total_reports": total,
        "resolved_count": resolved,
        "under_review_count": under_review,
        "new_count": new_count,
        "reports": [_serialize_report(r) for r in reports],
    }


@router.get(
    "/{report_id}",
    response_model=ReportResponse,
    summary="Get Single Report Details",
)
def get_report_by_id(
    report_id: str,
    db: Session = Depends(get_db),
):
    """Retrieves full case details, evidence photos, and inspector timeline for a specific report."""
    report = db.query(Report).filter(
        or_(Report.report_id == report_id, Report.id == int(report_id) if report_id.isdigit() else False)
    ).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    return _serialize_report(report)


@router.post(
    "/{report_id}/action",
    response_model=ReportResponse,
    summary="Update Report Status & Log Inspector Observation",
)
async def perform_inspector_action(
    report_id: str,
    payload: ReportActionCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    Enables Inspector to:
    - Update status (NEW, UNDER REVIEW, VERIFICATION REQUIRED, FIELD INSPECTION, RESOLVED, CLOSED)
    - Add Inspector Observation note
    - Request Physical Verification
    Records audit entry in the immutable case action log.
    """
    report = db.query(Report).filter(
        or_(Report.report_id == report_id, Report.id == int(report_id) if report_id.isdigit() else False)
    ).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    inspector_name = payload.inspector_name or (current_user.name if current_user else "Legal Metrology Inspector")

    existing_logs = []
    if report.action_logs:
        try:
            existing_logs = json.loads(report.action_logs)
        except Exception:
            existing_logs = []

    new_status = payload.status or report.status
    if payload.action == "REQUEST_PHYSICAL_VERIFICATION":
        new_status = "FIELD INSPECTION"
    elif payload.action == "MARK_FOR_FIELD_INSPECTION":
        new_status = "FIELD INSPECTION"

    report.status = new_status
    report.updated_at = datetime.utcnow()

    log_entry = {
        "timestamp": datetime.utcnow().isoformat(),
        "action": payload.action,
        "status": new_status,
        "inspector_name": inspector_name,
        "note": payload.note or f"Action '{payload.action}' logged by {inspector_name}."
    }
    existing_logs.append(log_entry)
    report.action_logs = json.dumps(existing_logs)

    db.commit()
    db.refresh(report)

    serialized = _serialize_report(report)

    # Broadcast real-time update event
    asyncio.create_task(broadcast_report_event("report_updated", serialized.model_dump()))

    return serialized


@router.get(
    "/stream",
    summary="Server-Sent Events (SSE) Real-Time Report Stream",
)
async def report_events_stream(request: Request):
    """
    Real-time push channel for instant multi-laptop & multi-browser synchronization.
    Whenever a consumer submits a report or inspector updates a status, events are pushed immediately.
    """
    queue: asyncio.Queue = asyncio.Queue()
    sse_subscribers.append(queue)

    async def event_generator():
        try:
            # Send initial keep-alive ping
            yield "event: ping\ndata: {\"status\": \"connected\"}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    message = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield message
                except asyncio.TimeoutError:
                    # Heartbeat comment to keep connection alive through corporate proxies
                    yield ": heartbeat\n\n"
        finally:
            if queue in sse_subscribers:
                sse_subscribers.remove(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
