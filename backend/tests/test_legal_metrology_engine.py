
"""
tests/test_legal_metrology_engine.py — Unit tests for Legal Metrology Rule Engine (LM001-LM012).
"""
import pytest
from app.compliance.rule_engine import LegalMetrologyRuleEngine


@pytest.fixture
def engine():
    return LegalMetrologyRuleEngine()


def test_lm001_manufacturer_details(engine):
    # Pass case: Name and address
    res = engine.validate_package({
        "manufacturer_name": "Haldiram Snacks Food Pvt Ltd",
        "manufacturer_address": "Sector 62, Noida, UP - 201307",
    })
    r1 = next(r for r in res["rules"] if r["id"] == "LM001")
    assert r1["status"] == "PASS"

    # Fail case: Brand only, no address
    res_fail = engine.validate_package({
        "brand": "Haldiram's",
        "manufacturer_name": "Haldiram's",
        "manufacturer_address": "",
    })
    r1_fail = next(r for r in res_fail["rules"] if r["id"] == "LM001")
    assert r1_fail["status"] == "FAIL"


def test_lm002_commodity_name(engine):
    # Pass case: Generic commodity name
    res = engine.validate_package({
        "brand": "Lays",
        "commodity_name": "Potato Chips",
    })
    r2 = next(r for r in res["rules"] if r["id"] == "LM002")
    assert r2["status"] == "PASS"

    # Fail case: Only brand detected
    res_fail = engine.validate_package({
        "brand": "Lays",
        "commodity_name": "Lays",
    })
    r2_fail = next(r for r in res_fail["rules"] if r["id"] == "LM002")
    assert r2_fail["status"] == "FAIL"


def test_lm003_net_quantity(engine):
    # Pass case: Legal metric unit
    res = engine.validate_package({
        "net_quantity": {"value": 500, "unit": "g"}
    })
    r3 = next(r for r in res["rules"] if r["id"] == "LM003")
    assert r3["status"] == "PASS"

    # Fail case: Zero value
    res_zero = engine.validate_package({
        "net_quantity": {"value": 0, "unit": "g"}
    })
    r3_zero = next(r for r in res_zero["rules"] if r["id"] == "LM003")
    assert r3_zero["status"] == "FAIL"

    # Fail case: Non-metric unit
    res_unit = engine.validate_package({
        "net_quantity": {"value": 10, "unit": "lbs"}
    })
    r3_unit = next(r for r in res_unit["rules"] if r["id"] == "LM003")
    assert r3_unit["status"] == "FAIL"


def test_lm004_month_year(engine):
    # Pass case: Both month and year
    res = engine.validate_package({
        "manufacture_month": "08",
        "manufacture_year": "2026",
    })
    r4 = next(r for r in res["rules"] if r["id"] == "LM004")
    assert r4["status"] == "PASS"

    # Fail case: Year only
    res_fail = engine.validate_package({
        "manufacture_month": "",
        "manufacture_year": "2026",
    })
    r4_fail = next(r for r in res_fail["rules"] if r["id"] == "LM004")
    assert r4_fail["status"] == "FAIL"


def test_lm005_mrp(engine):
    # Pass case: MRP with inclusive of all taxes
    res = engine.validate_package({
        "mrp": 199.0,
        "mrp_text": "MRP ₹199 (incl. of all taxes)",
    })
    r5 = next(r for r in res["rules"] if r["id"] == "LM005")
    assert r5["status"] == "PASS"

    # Fail case: Missing 'inclusive of all taxes'
    res_taxes = engine.validate_package({
        "mrp": 199.0,
        "mrp_text": "MRP ₹199",
    })
    r5_taxes = next(r for r in res_taxes["rules"] if r["id"] == "LM005")
    assert r5_taxes["status"] == "FAIL"

    # Fail case: Selling Price
    res_sp = engine.validate_package({
        "mrp": 199.0,
        "mrp_text": "Selling Price ₹199 (incl. of all taxes)",
    })
    r5_sp = next(r for r in res_sp["rules"] if r["id"] == "LM005")
    assert r5_sp["status"] == "FAIL"


def test_lm006_consumer_care(engine):
    # Pass case: Address and Phone
    res = engine.validate_package({
        "consumer_care": {
            "address": "Consumer Care Cell, ITC Limited, Kolkata",
            "phone": "1800-425-4444",
            "email": "",
        }
    })
    r6 = next(r for r in res["rules"] if r["id"] == "LM006")
    assert r6["status"] == "PASS"

    # Fail case: Both phone and email missing
    res_fail = engine.validate_package({
        "consumer_care": {
            "address": "Consumer Care Cell, ITC Limited, Kolkata",
            "phone": "",
            "email": "",
        }
    })
    r6_fail = next(r for r in res_fail["rules"] if r["id"] == "LM006")
    assert r6_fail["status"] == "FAIL"


def test_lm007_imported_product(engine):
    # Domestic product
    res_dom = engine.validate_package({"is_imported": False})
    r7_dom = next(r for r in res_dom["rules"] if r["id"] == "LM007")
    assert r7_dom["status"] == "PASS"

    # Imported with missing origin
    res_imp = engine.validate_package({
        "is_imported": True,
        "importer_name": "ABC Global",
        "importer_address": "Mumbai 400001",
        "country_of_origin": "",
    })
    r7_imp = next(r for r in res_imp["rules"] if r["id"] == "LM007")
    assert r7_imp["status"] == "FAIL"


def test_lm008_best_before_food(engine):
    # Food without best before -> FAIL
    res_food_fail = engine.validate_package({
        "category": "Packaged Food",
        "commodity_name": "Potato Chips",
        "best_before": "",
    })
    r8_food = next(r for r in res_food_fail["rules"] if r["id"] == "LM008")
    assert r8_food["status"] == "FAIL"

    # Non-food without best before -> PASS
    res_non_food = engine.validate_package({
        "category": "Personal Care",
        "commodity_name": "Shampoo",
        "best_before": "",
    })
    r8_non = next(r for r in res_non_food["rules"] if r["id"] == "LM008")
    assert r8_non["status"] == "PASS"


def test_lm012_dynamic_font_size(engine):
    # Display area 80 cm2 requires min 1.5mm font
    res_font_fail = engine.validate_package({
        "principal_display_area_cm2": 80.0,
        "detected_text_height_mm": {"mrp": 1.2},
    })
    r12 = next(r for r in res_font_fail["rules"] if r["id"] == "LM012")
    assert r12["status"] == "FAIL"

    res_font_pass = engine.validate_package({
        "principal_display_area_cm2": 80.0,
        "detected_text_height_mm": {"mrp": 1.8},
    })
    r12_pass = next(r for r in res_font_pass["rules"] if r["id"] == "LM012")
    assert r12_pass["status"] == "PASS"


def test_compliance_decision_and_score(engine):
    # Fully compliant sample packet
    perfect_packet = {
        "brand": "Haldiram's",
        "commodity_name": "Ready-to-eat savouries (TakaTak)",
        "category": "Packaged Food",
        "manufacturer_name": "Haldiram Snacks Food Pvt Ltd",
        "manufacturer_address": "Sector 62, Noida, UP - 201307",
        "is_imported": False,
        "net_quantity": {"value": 45, "unit": "g"},
        "mrp": 10.0,
        "mrp_text": "MRP Rs. 10.00 (inclusive of all taxes)",
        "manufacture_month": "08",
        "manufacture_year": "2024",
        "best_before": "4 months from manufacture",
        "consumer_care": {
            "address": "C-31, Sector 62, Noida - 201307",
            "phone": "0120-2401286",
            "email": "customercare@haldiram.com",
        },
        "principal_display_panel_detected": True,
        "principal_display_area_cm2": 150.0,
        "detected_text_height_mm": {"mrp": 2.5},
    }
    res = engine.validate_package(perfect_packet)
    assert res["status"] == "APPROVED"
    assert res["approved"] is True
    assert res["score"] == 100
    assert res["summary"]["critical_failed"] == 0
    assert res["summary"]["major_failed"] == 0
    assert len(res["violations"]["critical"]) == 0

    # Failing packet (missing MRP and missing Manufacturer address)
    bad_packet = dict(perfect_packet)
    bad_packet["manufacturer_address"] = ""
    bad_packet["mrp_text"] = "Selling Price Rs. 10.00"
    res_bad = engine.validate_package(bad_packet)
    assert res_bad["status"] == "REJECTED"
    assert res_bad["approved"] is False
    assert res_bad["summary"]["critical_failed"] >= 2
    assert res_bad["score"] <= 60
    assert len(res_bad["violations"]["critical"]) >= 2
