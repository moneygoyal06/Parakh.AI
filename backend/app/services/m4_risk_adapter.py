"""PARAKH AI: Member 4 Intelligent Weighted Risk Assessment Engine.

Implements the statutory weighted risk scoring system:
- Starts from base 100
- Deduct 25 per Critical finding (Missing MRP, Missing Net Qty, Missing Mfg, Missing Date, Missing Consumer Care, Missing Importer)
- Deduct 12 per Major finding (Font size violation, Missing Unit Sale Price, Missing Dimension, PDP placement)
- Deduct 5 per Minor finding (Readability, minor ambiguity, alignment warning)
- Clamped between 0 and 100
- Risk levels:
  * 90–100: Low Risk (Green)
  * 70–89:  Moderate Risk (Yellow)
  * 40–69:  High Risk (Orange)
  * 0–39:   Critical Risk (Red)
"""
from __future__ import annotations

import logging
from typing import Any, Dict, List, Optional
from app.schemas.risk import RiskAssessment

logger = logging.getLogger("parakh.risk.adapter")

CRITICAL_FIELDS = {
    "mrp", "net_quantity", "manufacturer", "date_information", "consumer_care",
    "importer_declarations", "lm001", "lm002", "lm003", "lm004", "lm005", "lm006", "lm007", "lm008"
}

MAJOR_FIELDS = {
    "font_size", "unit_sale_price", "size_dimension", "principal_display_panel",
    "lm009", "lm010", "lm011", "lm012"
}


class Member4RiskAdapter:
    """Adapter for Member 4 Weighted Risk Scoring Engine."""

    @staticmethod
    def calculate_risk(findings: List[Any]) -> RiskAssessment:
        """
        Calculates weighted risk score starting from 100 and deducting category weights:
        - Critical: 25
        - Major: 12
        - Minor: 5
        Score is clamped between 0 and 100.
        """
        critical_count = 0
        major_count = 0
        minor_count = 0

        for f in findings:
            status = getattr(f, "status", None) or (f.get("status") if isinstance(f, dict) else "POTENTIAL_ISSUE")
            if str(status).upper() in ("PASS", "CLEAR", "VERIFIED"):
                continue

            sev = str(getattr(f, "severity", None) or (f.get("severity") if isinstance(f, dict) else "MEDIUM")).upper()
            field_name = str(getattr(f, "field", None) or (f.get("field") if isinstance(f, dict) else "")).lower()
            rule_ref = str(getattr(f, "rule_reference", None) or (f.get("rule_reference") if isinstance(f, dict) else "")).lower()

            if sev == "CRITICAL" or field_name in CRITICAL_FIELDS or rule_ref in CRITICAL_FIELDS:
                critical_count += 1
            elif sev in ("MAJOR", "HIGH") or field_name in MAJOR_FIELDS or rule_ref in MAJOR_FIELDS:
                major_count += 1
            else:
                minor_count += 1

        # Base 100 minus weights
        deductions = (critical_count * 25) + (major_count * 12) + (minor_count * 5)
        final_score = max(0, min(100, 100 - deductions))

        # Classify risk level
        if final_score >= 90:
            level = "Low"
        elif final_score >= 70:
            level = "Moderate"
        elif final_score >= 40:
            level = "High"
        else:
            level = "Critical"

        notes = (
            f"Weighted Risk Score: {final_score}/100 ({level} Risk) with "
            f"{critical_count} Critical, {major_count} Major, {minor_count} Minor findings."
        )
        logger.info(notes)

        return RiskAssessment(
            score=final_score,
            level=level,
            risk_score=final_score,
            risk_level=level,
            critical_findings=critical_count,
            major_findings=major_count,
            minor_findings=minor_count,
            notes=notes,
        )
