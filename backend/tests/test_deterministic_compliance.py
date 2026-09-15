"""Deterministic test cases for Member 2 Compliance Engine integration.

Verifies the 3 core expected outcomes:
1. PASS: Compliant package with all statutory declarations present and valid.
2. POTENTIAL_ISSUE: Missing statutory MRP declaration or invalid format.
3. NEEDS_REVIEW / OUT_OF_SCOPE_REVIEW: Applicability exemption (bulk packaging > 25 kg).
"""
from app.schemas.ocr import OCRAnalysisOutput, DeclarationField
from app.services.m2_compliance_adapter import Member2ComplianceAdapter


def test_deterministic_case_1_pass():
    """Case 1: Fully compliant packaged food item."""
    ocr_data = OCRAnalysisOutput(
        product_name=DeclarationField(value="Britannia Good Day Cookies", confidence=0.98),
        category=DeclarationField(value="Packaged Food", confidence=0.95),
        mrp=DeclarationField(value="₹30", confidence=0.99),
        net_quantity=DeclarationField(value="100 g", confidence=0.98),
        manufacturer=DeclarationField(value="Britannia Industries Limited, 5/1A Hungerford Street, Kolkata 700017", confidence=0.97),
        date=DeclarationField(value="15/08/2026", confidence=0.95),
        batch=DeclarationField(value="BGD2608", confidence=0.94),
        raw_text="Consumer care: 1800-4254449, feedback@britindia.com",
    )

    output = Member2ComplianceAdapter.evaluate_compliance(ocr_data)
    findings_map = {f.field: f for f in output.findings}

    # Statutory declarations must PASS
    assert findings_map["mrp"].status == "PASS"
    assert findings_map["mrp"].rule_reference == "LMPC-R6(1)(e)"
    assert findings_map["net_quantity"].status == "PASS"
    assert findings_map["net_quantity"].rule_reference == "LMPC-R6(1)(d)"
    assert findings_map["manufacturer"].status == "PASS"
    assert findings_map["manufacturer"].rule_reference == "LMPC-R6(1)(a)"


def test_deterministic_case_2_potential_issue():
    """Case 2: Package with missing statutory MRP."""
    ocr_data = OCRAnalysisOutput(
        product_name=DeclarationField(value="Generic Snack", confidence=0.90),
        category=DeclarationField(value="Packaged Food", confidence=0.90),
        mrp=DeclarationField(value="", confidence=None),  # Missing MRP
        net_quantity=DeclarationField(value="50 g", confidence=0.95),
        manufacturer=DeclarationField(value="Snack Co, Industrial Area, Noida 201301", confidence=0.90),
        date=DeclarationField(value="01/09/2026", confidence=0.90),
    )

    output = Member2ComplianceAdapter.evaluate_compliance(ocr_data)
    mrp_finding = next((f for f in output.findings if f.field == "mrp"), None)

    assert mrp_finding is not None
    assert mrp_finding.status == "POTENTIAL_ISSUE"
    assert mrp_finding.severity == "HIGH"
    assert mrp_finding.rule_reference == "LMPC-R6(1)(e)"


def test_deterministic_case_3_applicability_exception():
    """Case 3: Package > 25 kg triggering Rule 26 exemption review."""
    ocr_data = OCRAnalysisOutput(
        product_name=DeclarationField(value="Commercial Detergent Drum", confidence=0.95),
        category=DeclarationField(value="Household Cleaning", confidence=0.95),
        net_quantity=DeclarationField(value="30 kg", confidence=0.99),  # Over 25 kg
        mrp=DeclarationField(value="₹3500", confidence=0.95),
        manufacturer=DeclarationField(value="Industrial Chemicals Ltd, Mumbai 400001", confidence=0.95),
    )

    output = Member2ComplianceAdapter.evaluate_compliance(ocr_data)
    app_finding = next((f for f in output.findings if f.field == "applicability"), None)

    assert app_finding is not None
    assert app_finding.rule_reference == "EXC-OVER-25"
    assert app_finding.status == "POTENTIAL_ISSUE"
