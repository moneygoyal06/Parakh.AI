"""Unit tests for Member 4 Weighted Risk Scoring Engine (app.services.m4_risk_adapter)."""
from app.services.m4_risk_adapter import Member4RiskAdapter


def test_empty_or_all_pass_findings_yield_full_score_low_risk():
    res = Member4RiskAdapter.calculate_risk([])
    assert res.score == 100
    assert res.level == "Low"

    # All passing findings must yield 100 score (Low risk)
    pass_findings = [
        {"field": "mrp", "status": "PASS", "severity": "LOW", "confidence": 0.99},
        {"field": "net_quantity", "status": "PASS", "severity": "LOW", "confidence": 0.98},
    ]
    res_pass = Member4RiskAdapter.calculate_risk(pass_findings)
    assert res_pass.score == 100
    assert res_pass.level == "Low"
    assert res_pass.critical_findings == 0
    assert res_pass.major_findings == 0
    assert res_pass.minor_findings == 0


def test_weighted_risk_deductions_and_levels():
    # 1. 1 Minor finding: 100 - 5 = 95 -> Low Risk (90-100)
    res_minor = Member4RiskAdapter.calculate_risk([
        {"finding_id": "F1", "status": "POTENTIAL_ISSUE", "severity": "LOW"}
    ])
    assert res_minor.score == 95
    assert res_minor.level == "Low"
    assert res_minor.minor_findings == 1

    # 2. 1 Major finding: 100 - 12 = 88 -> Moderate Risk (70-89)
    res_major = Member4RiskAdapter.calculate_risk([
        {"finding_id": "F2", "status": "POTENTIAL_ISSUE", "severity": "MAJOR", "field": "unit_sale_price"}
    ])
    assert res_major.score == 88
    assert res_major.level == "Moderate"
    assert res_major.major_findings == 1

    # 3. 1 Critical finding: 100 - 25 = 75 -> Moderate Risk (70-89)
    res_crit_1 = Member4RiskAdapter.calculate_risk([
        {"finding_id": "F3", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "mrp"}
    ])
    assert res_crit_1.score == 75
    assert res_crit_1.level == "Moderate"
    assert res_crit_1.critical_findings == 1

    # 4. 2 Critical findings: 100 - 50 = 50 -> High Risk (40-69)
    res_crit_2 = Member4RiskAdapter.calculate_risk([
        {"finding_id": "F4", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "mrp"},
        {"finding_id": "F5", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "net_quantity"},
    ])
    assert res_crit_2.score == 50
    assert res_crit_2.level == "High"
    assert res_crit_2.critical_findings == 2

    # 5. 3 Critical + 1 Major: 100 - (75 + 12) = 13 -> Critical Risk (0-39)
    res_crit_3 = Member4RiskAdapter.calculate_risk([
        {"finding_id": "F6", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "mrp"},
        {"finding_id": "F7", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "net_quantity"},
        {"finding_id": "F8", "status": "POTENTIAL_ISSUE", "severity": "CRITICAL", "field": "manufacturer"},
        {"finding_id": "F9", "status": "POTENTIAL_ISSUE", "severity": "MAJOR", "field": "font_size"},
    ])
    assert res_crit_3.score == 13
    assert res_crit_3.level == "Critical"
    assert res_crit_3.critical_findings == 3
    assert res_crit_3.major_findings == 1
