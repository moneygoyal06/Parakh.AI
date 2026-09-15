"""PARAKH AI: Member 2 Compliance Engine Adapter.

Bridges backend structured OCR outputs (from Member 1 AI) into Member 2's
LMPC rule engine and official government guidelines (FSSAI/BIS/DCA),
and normalizes the results into backend FindingItem contracts.
"""
from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from app.schemas.ocr import OCRAnalysisOutput
from app.schemas.compliance import ComplianceAnalysisOutput, FindingItem
from app.compliance.engine import evaluate as evaluate_lmpc
from app.compliance.government import evaluate_government_guidance

logger = logging.getLogger("parakh.compliance.adapter")

CATEGORY_MAP: Dict[str, str] = {
    # Food & Beverage aliases
    "food": "Packaged Food",
    "packaged food": "Packaged Food",
    "packaged_food": "Packaged Food",
    "biscuits & bakery": "Packaged Food",
    "bakery": "Packaged Food",
    "snacks": "Packaged Food",
    "snack": "Packaged Food",
    "snacks & munchies": "Packaged Food",
    "ready-to-eat savouries": "Packaged Food",
    "savouries": "Packaged Food",
    "namkeen": "Packaged Food",
    "chips": "Packaged Food",
    "confectionery": "Packaged Food",
    "groceries": "Packaged Food",
    "dairy": "Packaged Food",
    "beverage": "Beverages",
    "beverages": "Beverages",
    "drinks": "Beverages",
    "tea & coffee": "Beverages",
    # Personal Care & Cleaning
    "cosmetics": "Cosmetics and Personal Care",
    "personal care": "Cosmetics and Personal Care",
    "cosmetics and personal care": "Cosmetics and Personal Care",
    "beauty": "Cosmetics and Personal Care",
    "cleaning": "Household Cleaning",
    "household cleaning": "Household Cleaning",
    "detergent": "Household Cleaning",
    # Electronics & Hardware
    "electronics": "Electronics",
    "electronic": "Electronics",
    "appliances": "Electronics",
    "gadgets": "Electronics",
    # Apparel
    "garments": "Garments",
    "apparel": "Garments",
    "clothing": "Garments",
    "footwear": "Footwear",
    "shoes": "Footwear",
    # Misc
    "toys": "Toys",
    "stationery": "Stationery",
    "homeware": "Homeware",
    "medical devices": "Medical Devices",
    "medical": "Medical Devices",
    "cement": "Cement",
    "fertilizer": "Fertilizer",
    "agricultural produce": "Agricultural Produce",
    "tobacco products": "Tobacco Products",
    "tobacco": "Tobacco Products",
}

# Standard mandatory fields under LMPC Rule 6 that carry HIGH severity when absent
MANDATORY_HIGH_SEVERITY_FIELDS = {"mrp", "net_quantity", "manufacturer"}


class Member2ComplianceAdapter:
    """Adapter for Member 2's Legal Metrology Compliance Engine."""

    @staticmethod
    def normalize_category(category_raw: Optional[str]) -> str:
        """Maps diverse category strings or aliases to Member 2's canonical categories."""
        if not category_raw:
            return "Packaged Food"

        cleaned = category_raw.strip().lower().replace("_", " ")
        if cleaned in CATEGORY_MAP:
            return CATEGORY_MAP[cleaned]

        # Check partial keywords
        for key, canonical in CATEGORY_MAP.items():
            if key in cleaned:
                return canonical

        return "Packaged Food"

    @classmethod
    def build_package_payload(
        cls,
        ocr_data: OCRAnalysisOutput,
        category: Optional[str] = None,
        evidence_scope: str = "structured_record",
        consumer_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Converts backend OCRAnalysisOutput to Member 2's expected package dictionary."""
        effective_category = cls.normalize_category(
            category or (ocr_data.category.value if ocr_data.category else None)
        )

        package: Dict[str, Any] = {
            "product_name": (ocr_data.product_name.value or "").strip() if ocr_data.product_name else "",
            "category": effective_category,
            "net_quantity": (ocr_data.net_quantity.value or "").strip() if ocr_data.net_quantity else "",
            "mrp": (ocr_data.mrp.value or "").strip() if ocr_data.mrp else "",
            "manufacturer": (ocr_data.manufacturer.value or "").strip() if ocr_data.manufacturer else "",
            "date_information": (ocr_data.date.value or "").strip() if ocr_data.date else "",
            "batch_number": (ocr_data.batch.value or "").strip() if ocr_data.batch else "",
            "evidence_scope": evidence_scope,
            "field_confidence": {},
        }

        if consumer_type:
            package["consumer_type"] = consumer_type

        # Extract consumer contact if present in raw text or field
        consumer_contact = ""
        if hasattr(ocr_data, "consumer_care") and getattr(ocr_data, "consumer_care") and getattr(ocr_data, "consumer_care").value:
            consumer_contact = getattr(ocr_data, "consumer_care").value.strip()
        elif ocr_data.raw_text:
            contact_match = re.search(r"(?:\+?\d[\d\s-]{7,}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})", ocr_data.raw_text)
            if contact_match:
                consumer_contact = contact_match.group(0).strip()

        package["consumer_information"] = consumer_contact

        # Extract FSSAI licence if present in raw text
        if effective_category in {"Packaged Food", "Beverages"} and ocr_data.raw_text:
            fssai_match = re.search(r"\b\d{14}\b", ocr_data.raw_text)
            if fssai_match:
                package["fssai_license_number"] = fssai_match.group(0)

        # Populate field confidences
        conf_map = package["field_confidence"]
        if ocr_data.product_name and ocr_data.product_name.confidence:
            conf_map["product_name"] = ocr_data.product_name.confidence
        if ocr_data.net_quantity and ocr_data.net_quantity.confidence:
            conf_map["net_quantity"] = ocr_data.net_quantity.confidence
        if ocr_data.mrp and ocr_data.mrp.confidence:
            conf_map["mrp"] = ocr_data.mrp.confidence
        if ocr_data.manufacturer and ocr_data.manufacturer.confidence:
            conf_map["manufacturer"] = ocr_data.manufacturer.confidence
        if ocr_data.date and ocr_data.date.confidence:
            conf_map["date_information"] = ocr_data.date.confidence
        if consumer_contact:
            conf_map["consumer_information"] = 0.92

        return package

    @classmethod
    def evaluate_compliance(
        cls,
        ocr_data: OCRAnalysisOutput,
        category: Optional[str] = None,
        consumer_type: Optional[str] = None,
    ) -> ComplianceAnalysisOutput:
        """
        Executes Member 2's full rule evaluation and government guidance on structured OCR data,
        and returns a normalized ComplianceAnalysisOutput containing explainable FindingItems.
        """
        package = cls.build_package_payload(
            ocr_data=ocr_data,
            category=category,
            consumer_type=consumer_type,
        )

        logger.info("Executing Member 2 compliance evaluation for category: %s", package["category"])

        # 1. Evaluate LMPC Statutory Rules
        lmpc_result = evaluate_lmpc(package)

        # 2. Evaluate Government Guidance (FSSAI / DCA / BIS)
        gov_result = evaluate_government_guidance(package)

        findings: List[FindingItem] = []

        # 3. Process LMPC Potential Issues
        for issue_dict in lmpc_result.get("findings", []):
            field = issue_dict.get("field", "declaration")
            severity = (
                "HIGH"
                if field in MANDATORY_HIGH_SEVERITY_FIELDS
                else "MEDIUM"
            )
            findings.append(
                FindingItem(
                    field=field,
                    status=issue_dict.get("status", "POTENTIAL_ISSUE"),
                    reason=issue_dict.get("reason", "Declaration compliance issue detected."),
                    confidence=issue_dict.get("confidence", 0.90),
                    severity=severity,
                    rule_reference=issue_dict.get("rule_reference", "LMPC-R6"),
                )
            )

        # 4. Process LMPC Passed Checks
        for check_dict in lmpc_result.get("checks", []):
            field = check_dict.get("field", "declaration")
            findings.append(
                FindingItem(
                    field=field,
                    status="PASS",
                    reason=check_dict.get("reason", "Declaration is valid and meets statutory requirements."),
                    confidence=check_dict.get("confidence", 0.95),
                    severity="LOW",
                    rule_reference=check_dict.get("rule_reference", "LMPC-R6"),
                )
            )

        # 5. Process Incomplete Evidence / Not Assessed
        for na_dict in lmpc_result.get("not_assessed", []):
            field = na_dict.get("field", "declaration")
            findings.append(
                FindingItem(
                    field=field,
                    status="NEEDS_REVIEW",
                    reason=na_dict.get("reason", "Incomplete image coverage; absence requires inspector review."),
                    confidence=0.85,
                    severity="LOW",
                    rule_reference=na_dict.get("rule_reference", "LMPC-R6"),
                )
            )

        # 6. Process Government Guidelines Potential Issues
        for gov_issue in gov_result.get("guideline_findings", []):
            field = gov_issue.get("field", "guideline")
            findings.append(
                FindingItem(
                    field=field,
                    status="POTENTIAL_ISSUE",
                    reason=gov_issue.get("reason", "Offline guideline check issue detected."),
                    confidence=0.88,
                    severity="MEDIUM",
                    rule_reference=gov_issue.get("rule_reference", "GOV-GUIDELINE"),
                )
            )

        # 7. Process Government Guidelines Passed Checks
        for gov_check in gov_result.get("guideline_checks", []):
            field = gov_check.get("field", "guideline")
            # Only add if not already in findings to avoid duplicates
            if not any(f.field == field and f.status == "PASS" for f in findings):
                findings.append(
                    FindingItem(
                        field=field,
                        status="PASS",
                        reason=gov_check.get("reason", "Guideline check passed."),
                        confidence=0.95,
                        severity="LOW",
                        rule_reference=gov_check.get("rule_reference", "GOV-GUIDELINE"),
                    )
                )

        return ComplianceAnalysisOutput(findings=findings)
