"""
tests/test_compliance_engine_api.py — Verification of Legal Metrology Compliance Engine on API endpoints.
"""
from fastapi.testclient import TestClient
from app.main import app
from app.schemas.ocr import OCRAnalysisOutput, DeclarationField, NetQuantitySchema, ConsumerCareSchema
from app.services.compliance_service import ComplianceService
from app.compliance.rule_engine import rule_engine

client = TestClient(app)


def test_rule_engine_approved_case():
    """Verify that a compliant product receives APPROVED status and high score."""
    packet = {
        "brand": "Britannia",
        "commodity_name": "Marie Gold Biscuits",
        "category": "Packaged Food",
        "manufacturer_name": "Britannia Industries Ltd",
        "manufacturer_address": "5/1A Hungerford Street, Kolkata 700017, West Bengal",
        "net_quantity": {"value": 250.0, "unit": "g"},
        "mrp": 35.0,
        "mrp_text": "MRP Rs. 35.00 (incl. of all taxes)",
        "manufacture_month": "08",
        "manufacture_year": "2026",
        "best_before": "Best before 6 months from packaging",
        "consumer_care": {
            "address": "Consumer Care Cell, Britannia Industries, Kolkata",
            "phone": "1800-425-4444",
            "email": "feedback@britindia.com",
        },
        "unit_sale_price": "Rs. 0.14 / g",
        "principal_display_panel_detected": True,
        "principal_display_area_cm2": 150.0,
        "detected_text_height_mm": {"mrp": 2.5, "net_quantity": 2.5},
    }

    res = rule_engine.validate_package(packet)
    assert res["status"] == "APPROVED"
    assert res["approved"] is True
    assert res["score"] == 100
    assert res["summary"]["critical_failed"] == 0
    assert res["summary"]["major_failed"] == 0
    assert res["summary"]["passed"] == 12
    assert len(res["rules"]) == 12
    assert len(res["violations"]["critical"]) == 0


def test_rule_engine_rejected_case():
    """Verify that a product with violations is marked REJECTED."""
    packet = {
        "brand": "GenericCo",
        "commodity_name": "GenericCo",  # Fails LM002: brand only, no generic name
        "category": "Packaged Food",
        "manufacturer_name": "GenericCo Ltd",
        "manufacturer_address": "",  # Fails LM001: no postal address
        "net_quantity": {"value": 0, "unit": "g"},  # Fails LM003: zero quantity
        "mrp_text": "Selling Price Rs. 50",  # Fails LM005: non-statutory selling price term & missing 'incl of all taxes'
        "manufacture_month": "08",
        "manufacture_year": "",  # Fails LM004: missing year
        "consumer_care": {},  # Fails LM006: missing contact
    }

    res = rule_engine.validate_package(packet)
    assert res["status"] == "REJECTED"
    assert res["approved"] is False
    assert res["summary"]["critical_failed"] > 0
    assert res["score"] < 50
    assert len(res["violations"]["critical"]) > 0


def test_compliance_service_integration():
    """Verify ComplianceService creates both typed findings and assessment."""
    ocr_data = OCRAnalysisOutput(
        brand="Sunfeast",
        commodity_name="Marie Light Biscuits",
        product_name=DeclarationField(value="Sunfeast Marie Light Biscuits", confidence=0.98),
        category=DeclarationField(value="Packaged Food", confidence=0.95),
        manufacturer_name="ITC Limited",
        manufacturer_address="37 J.L. Nehru Road, Kolkata 700071",
        manufacturer=DeclarationField(value="ITC Limited, 37 J.L. Nehru Road, Kolkata 700071", confidence=0.95),
        net_quantity_parsed=NetQuantitySchema(value=100.0, unit="g"),
        net_quantity=DeclarationField(value="100 g", confidence=0.98),
        mrp_val=20.0,
        mrp_text="MRP Rs. 20.00 (inclusive of all taxes)",
        mrp=DeclarationField(value="Rs. 20.00", confidence=0.96),
        manufacture_month="08",
        manufacture_year="2026",
        date=DeclarationField(value="08/2026", confidence=0.92),
        best_before="Best before 9 months from pkd",
        consumer_care=ConsumerCareSchema(
            address="ITC Quality Care, Kolkata",
            phone="1800-345-0000",
            email="itccares@itc.in",
        ),
        unit_sale_price="Rs. 0.20 / g",
        principal_display_panel_detected=True,
    )

    output = ComplianceService.evaluate_compliance(ocr_data)
    assert output.assessment is not None
    assert output.assessment.status == "APPROVED"
    assert output.assessment.approved is True
    assert output.assessment.score >= 90
    assert len(output.assessment.rules) == 12
    assert len(output.findings) >= 12
