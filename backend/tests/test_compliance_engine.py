"""Unit tests for Member 2 LMPC Rule Engine (app.compliance.engine)."""
from app.compliance.engine import evaluate, load_rules


def test_missing_declaration_is_potential_issue():
    rules = load_rules()
    package = {
        "category": "Packaged Food",
        "product_name": "Test Biscuit",
        "net_quantity": "800 g",
        "mrp": "₹50",
        "manufacturer": "Acme Foods, Delhi 110001",
        "date_information": "Jan 2026",
        # consumer_information is missing
    }
    result = evaluate(package, rules)
    assert result["compliance_status"] == "NEEDS_REVIEW"
    assert len(result["findings"]) > 0
    assert all(item["status"] == "POTENTIAL_ISSUE" for item in result["findings"])
    assert any(item["field"] == "consumer_information" for item in result["findings"])


def test_complete_package_has_no_potential_issues():
    rules = load_rules()
    package = {
        "category": "Household Cleaning",
        "product_name": "Sparkle Dish Cleaner",
        "net_quantity": "800 g",
        "mrp": "₹150",
        "manufacturer": "Acme Cleaners Pvt Ltd, Industrial Area, Delhi 110001",
        "date_information": "Jan 2026",
        "consumer_information": "care@acmeproducts.example",
    }
    result = evaluate(package, rules)
    assert result["compliance_status"] == "NO_POTENTIAL_ISSUE_DETECTED"
    assert len(result["findings"]) == 0
    assert len(result["checks"]) >= 6


def test_bulk_package_triggers_applicability_exception():
    rules = load_rules()
    # Packages > 25 kg trigger Rule 26 exemption: OUT_OF_SCOPE_REVIEW
    package = {
        "category": "Homeware",
        "net_quantity": "26 kg",
    }
    result = evaluate(package, rules)
    assert result["compliance_status"] == "OUT_OF_SCOPE_REVIEW"
    assert len(result["findings"]) == 1
    assert result["findings"][0]["rule_reference"] == "EXC-OVER-25"


def test_partial_photo_does_not_infer_absence_as_violation():
    rules = load_rules()
    package = {
        "category": "Packaged Food",
        "evidence_scope": "partial_or_unknown",
        "product_name": "Test Product",
    }
    result = evaluate(package, rules)
    assert result["compliance_status"] == "INSUFFICIENT_EVIDENCE"
    assert result["findings"] == []
    assert any(item["field"] == "mrp" for item in result["not_assessed"])


def test_unsupported_category_triggers_ruleset_selection_review():
    rules = load_rules()
    package = {
        "category": "CompletelyUnknownCategory123",
        "product_name": "Uncategorized Item",
    }
    result = evaluate(package, rules)
    assert result["compliance_status"] == "NEEDS_REVIEW"
    assert result["findings"][0]["rule_reference"] == "RULESET-SELECTION"
