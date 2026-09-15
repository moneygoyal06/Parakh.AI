"""Unit tests for Member 2 Government Guidelines Engine (app.compliance.government)."""
from app.compliance.government import (
    evaluate_government_guidance,
    load_guidance,
    load_registry,
)


def test_government_guidelines_food_fssai():
    guidance = load_guidance()
    registry = load_registry()

    package = {
        "product_name": "Example Food",
        "category": "Packaged Food",
        "net_quantity": "500 g",
        "mrp": "₹120",
        "unit_sale_price": "₹0.24",
        "manufacturer": "Example Foods Pvt. Ltd., Mumbai 400001",
        "date_information": "Packed: Aug 2026",
        "consumer_information": "care@example.com",
        "fssai_license_number": "12345678901234",
        "ingredients": "Wheat flour, sugar, edible vegetable oil",
        "nutrition_information": "Energy 450 kcal per 100 g",
        "vegetarian_nonvegetarian_symbol": "VEG",
        "batch_number": "EF-0826-A",
        "best_before_or_expiry": "Best before 6 months from packing",
        "evidence_scope": "structured_record",
    }

    result = evaluate_government_guidance(package, guidance, registry)
    assert len(result["guideline_findings"]) == 0
    assert any(item["field"] == "fssai_license_number" for item in result["guideline_checks"])
    assert any(item["field"] == "vegetarian_nonvegetarian_symbol" for item in result["guideline_checks"])
    assert any(item["type"] == "OFFLINE_FSSAI_REGISTRY_NOT_LOADED" for item in result["verification_limitations"])


def test_invalid_fssai_number_is_flagged():
    guidance = load_guidance()
    package = {
        "category": "Packaged Food",
        "fssai_license_number": "12345",  # Invalid: not 14 digits
    }
    result = evaluate_government_guidance(package, guidance)
    assert any(
        item["field"] == "fssai_license_number" and item["status"] == "POTENTIAL_ISSUE"
        for item in result["guideline_findings"]
    )
