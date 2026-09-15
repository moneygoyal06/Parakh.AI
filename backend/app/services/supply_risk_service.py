import logging
from typing import Any, Dict, List, Tuple
from app.schemas.supply_inspection import (
    SupplyScoreBreakdownSchema,
    ScoreReasonSchema,
    SupplyFindingSchema,
)

logger = logging.getLogger("parakh.supply_risk_service")


class SupplyRiskService:
    """
    Transparent Legal Metrology Risk Engine for Supply Consignments.
    
    Produces an explainable inspection priority risk score from 0 to 100:
    Higher score indicates higher risk and urgency for immediate physical inspection.
    
    Factors considered:
    - Mandatory manufacturer / commodity declaration concern: +30
    - Potential MRP declaration / calculation / tax inclusion concern: +25
    - Net quantity standard metric unit / declaration concern: +20
    - Date / batch / best-before declaration issue: +15
    - Consumer care helpline / email declaration issue: +15
    - Low OCR confidence declaration (< 60%): +12
    - Other statutory rule indicators: +10
    """

    @classmethod
    def evaluate_product_risk(
        cls,
        findings: List[SupplyFindingSchema],
        declarations: Dict[str, Any],
        overall_confidence: float = 0.9,
    ) -> SupplyScoreBreakdownSchema:
        score = 0
        reasons: List[ScoreReasonSchema] = []
        low_confidence_flag = False

        # 1. Inspect findings from Legal Metrology Rule Engine
        for finding in findings:
            f_field = (finding.field or "").lower()
            f_type = (finding.type or "").lower()
            f_sev = (finding.severity or "medium").lower()
            rule_ref = finding.rule_reference or "LM-RULE"
            conf = finding.confidence

            # Mandatory declarations (Manufacturer, Packer, Commodity name)
            if any(k in f_field for k in ["manufacturer", "commodity", "packer", "origin"]) or "lm001" in rule_ref.lower() or "lm002" in rule_ref.lower() or "lm007" in rule_ref.lower():
                pts = 30 if f_sev in ("high", "critical") else 20
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Mandatory declaration concern",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or "Mandatory manufacturer/commodity declaration requires inspection verification.",
                    )
                )

            # MRP concern
            elif "mrp" in f_field or "lm005" in rule_ref.lower():
                pts = 25 if f_sev in ("high", "critical") else 15
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Potential MRP issue",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or "Maximum Retail Price declaration format or tax inclusion issue.",
                    )
                )

            # Net quantity concern
            elif "quantity" in f_field or "net" in f_field or "lm003" in rule_ref.lower():
                pts = 20 if f_sev in ("high", "critical") else 12
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Net quantity declaration concern",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or "Net quantity metric unit or standard representation issue.",
                    )
                )

            # Consumer care concern
            elif "consumer" in f_field or "care" in f_field or "helpline" in f_field or "lm006" in rule_ref.lower():
                pts = 15 if f_sev in ("high", "critical") else 10
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Consumer information concern",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or "Consumer care address, telephone, or email address missing or ambiguous.",
                    )
                )

            # Date / batch concern
            elif any(k in f_field for k in ["date", "batch", "expiry", "mfd", "pkd"]) or "lm004" in rule_ref.lower() or "lm008" in rule_ref.lower():
                pts = 15 if f_sev in ("high", "critical") else 10
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Date / batch declaration issue",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or "Month/year of manufacture or batch coding requires inspection.",
                    )
                )

            # Other statutory indicators (e.g. Unit sale price, dimensions, font size)
            else:
                pts = 10
                score += pts
                reasons.append(
                    ScoreReasonSchema(
                        factor="Other statutory compliance indicators",
                        points=pts,
                        rule=rule_ref,
                        detail=finding.description or f"Statutory requirement ({finding.title or f_field}) flagged for verification.",
                    )
                )

            if conf > 0 and conf < 0.65:
                low_confidence_flag = True

        # 2. Check for low-confidence extracted fields (only for detected values with poor OCR clarity)
        if declarations:
            for k, v in declarations.items():
                if isinstance(v, dict):
                    c = v.get("confidence")
                    val = v.get("value")
                    if val and c is not None and 0 < c < 0.60:
                        low_confidence_flag = True
                        pts = 8
                        score += pts
                        reasons.append(
                            ScoreReasonSchema(
                                factor="Low-confidence declaration",
                                points=pts,
                                rule="OCR-CONF",
                                detail=f"Extracted field '{k}' has low clarity ({int(c * 100)}%) and requires inspector audit.",
                            )
                        )

        # Baseline clamp: 0 to 100
        final_score = min(100, max(0, score))

        # Classify risk level:
        # Score 0-29: LOW (Statutory compliance met or minor non-actionable remarks)
        # Score 30-59: MEDIUM (Declaration ambiguity or single missing secondary declaration)
        # Score 60-100: HIGH (Multiple critical violations, missing manufacturer/MRP/metric net qty)
        if final_score >= 60:
            level = "HIGH"
        elif final_score >= 30:
            level = "MEDIUM"
        elif low_confidence_flag and final_score > 15:
            level = "NEEDS_REVIEW"
        else:
            level = "LOW"

        return SupplyScoreBreakdownSchema(
            risk_score=final_score,
            risk_level=level,
            reasons=reasons,
        )
