"""Unit tests for Member 2 Compliance Adapter (app.services.m2_compliance_adapter)."""
from app.schemas.ocr import OCRAnalysisOutput, DeclarationField
from app.services.m2_compliance_adapter import Member2ComplianceAdapter


def test_category_normalization():
    assert Member2ComplianceAdapter.normalize_category("Food") == "Packaged Food"
    assert Member2ComplianceAdapter.normalize_category("packaged_food") == "Packaged Food"
    assert Member2ComplianceAdapter.normalize_category("Biscuits & Bakery") == "Packaged Food"
    assert Member2ComplianceAdapter.normalize_category("Beverage") == "Beverages"
    assert Member2ComplianceAdapter.normalize_category("Electronics") == "Electronics"
    assert Member2ComplianceAdapter.normalize_category(None) == "Packaged Food"


def test_adapter_payload_and_evaluation():
    ocr_data = OCRAnalysisOutput(
        product_name=DeclarationField(value="Marie Light", confidence=0.98),
        category=DeclarationField(value="Biscuits & Bakery", confidence=0.95),
        mrp=DeclarationField(value="₹20", confidence=0.99),
        net_quantity=DeclarationField(value="200 g", confidence=0.97),
        manufacturer=DeclarationField(value="ITC Limited, Kolkata 700071", confidence=0.96),
        date=DeclarationField(value="Jan 2025", confidence=0.94),
        batch=DeclarationField(value="SFM2501A", confidence=0.93),
        raw_text="Customer care: 1800-345-0005, complaints@itc.in",
    )

    output = Member2ComplianceAdapter.evaluate_compliance(ocr_data)
    assert len(output.findings) > 0

    # Ensure statutory fields have findings
    field_names = {f.field for f in output.findings}
    assert "mrp" in field_names
    assert "net_quantity" in field_names
    assert "manufacturer" in field_names

    # Check that valid fields receive PASS
    mrp_finding = next(f for f in output.findings if f.field == "mrp")
    assert mrp_finding.status == "PASS"
    assert mrp_finding.severity == "LOW"
    assert mrp_finding.rule_reference == "LMPC-R6(1)(e)"

    qty_finding = next(f for f in output.findings if f.field == "net_quantity")
    assert qty_finding.status == "PASS"
    assert qty_finding.severity == "LOW"
    assert qty_finding.rule_reference == "LMPC-R6(1)(d)"
