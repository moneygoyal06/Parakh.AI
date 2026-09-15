import io
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal, Base, engine
from app.models.supply_inspection import SupplyInspection, SupplyProduct
from app.services.supply_risk_service import SupplyRiskService
from app.schemas.supply_inspection import SupplyFindingSchema, EvidenceRegionSchema


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c


def test_supply_risk_engine_explainable():
    # Test transparent explainable risk engine with multiple statutory concerns
    findings = [
        SupplyFindingSchema(
            type="Manufacturer Declaration",
            field="manufacturer",
            severity="high",
            confidence=0.94,
            rule_reference="LM001",
            title="Manufacturer & Address Missing",
            description="Complete legal address and postal code missing.",
            evidence_region=EvidenceRegionSchema(x=10, y=20, width=100, height=50),
        ),
        SupplyFindingSchema(
            type="MRP Issue",
            field="mrp",
            severity="high",
            confidence=0.91,
            rule_reference="LM005",
            title="MRP Inclusive of all taxes missing",
            description="MRP is declared without mandatory tax inclusive statement.",
            evidence_region=EvidenceRegionSchema(x=30, y=80, width=120, height=40),
        ),
    ]
    declarations = {
        "product_name": {"value": "Sample Biscuit Pack", "confidence": 0.95},
        "mrp": {"value": "50.00", "confidence": 0.91},
        "net_quantity": {"value": "200 g", "confidence": 0.45},  # low confidence
    }

    breakdown = SupplyRiskService.evaluate_product_risk(findings, declarations, overall_confidence=0.92)

    assert breakdown.risk_score >= 60
    assert breakdown.risk_level in ("HIGH", "MEDIUM")
    assert len(breakdown.reasons) >= 2
    # Ensure explainable breakdown factors exist
    factors = [r.factor for r in breakdown.reasons]
    assert any("Mandatory" in f for f in factors)
    assert any("MRP" in f for f in factors)
    assert any("Low-confidence" in f for f in factors)


def test_create_and_upload_supply_consignment(client):
    # 1. Create Supply Consignment
    create_payload = {
        "supplier": "National Distributors Corp",
        "category": "Packaged Food",
        "location": "North Regional Depot",
        "inspector_id": 105,
        "inspector_name": "Insp. Sharma",
        "notes": "Consignment screening batch #482",
    }
    res = client.post("/supply-inspection", json=create_payload)
    assert res.status_code == 201
    data = res.json()
    supply_id = data["supply_inspection_id"]
    assert supply_id.startswith("SUP-")
    assert data["status"] == "CREATED"

    # 2. Upload Batch Images (test with 3 simulated images)
    files = [
        ("files", ("pack_01.jpg", b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"A" * 100, "image/jpeg")),
        ("files", ("pack_02.png", b"\x89PNG\r\n\x1a\n" + b"B" * 100, "image/png")),
        ("files", ("pack_03.jpg", b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"C" * 100, "image/jpeg")),
    ]
    upload_res = client.post(f"/supply-inspection/{supply_id}/upload", files=files)
    assert upload_res.status_code == 201
    upload_data = upload_res.json()
    assert upload_data["total_images"] == 3

    # 3. Check status
    status_res = client.get(f"/supply-inspection/{supply_id}/status")
    assert status_res.status_code == 200
    s_data = status_res.json()
    assert s_data["total"] == 3
    assert s_data["processed"] == 0

    # 4. Trigger Batch Analysis
    analyze_res = client.post(f"/supply-inspection/{supply_id}/analyze")
    assert analyze_res.status_code == 200

    # 5. Fetch full detail
    detail_res = client.get(f"/supply-inspection/{supply_id}")
    assert detail_res.status_code == 200
    det = detail_res.json()
    assert det["supply_id"] == supply_id
    assert det["total_products"] == 3
    assert len(det["products"]) == 3

    # Verify priority sorting: Highest risk score first
    scores = [p["risk_score"] or 0 for p in det["products"]]
    assert scores == sorted(scores, reverse=True)

    # 6. Test Inspector Decision recording
    first_prod_id = det["products"][0]["product_id"]
    decision_payload = {
        "decision": "mark_for_physical_inspection",
        "note": "Critical MRP discrepancy detected during screening.",
    }
    dec_res = client.post(
        f"/supply-inspection/{supply_id}/product/{first_prod_id}/decision",
        json=decision_payload,
    )
    assert dec_res.status_code == 200
    dec_data = dec_res.json()
    assert dec_data["product_id"] == first_prod_id
    assert dec_data["inspector_decision"] == "mark_for_physical_inspection"

    # 7. Test Export CSV
    export_res = client.get(f"/supply-inspection/{supply_id}/export")
    assert export_res.status_code == 200
    assert "PARAKH AI - SUPPLY CONSIGNMENT INSPECTION REPORT" in export_res.text
    assert supply_id in export_res.text
    assert first_prod_id in export_res.text
