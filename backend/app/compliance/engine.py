"""PARAKH AI: Legal Metrology Packaged Commodities Rule Engine.

Adapted from Member 2's reference engine implementation.
Evaluates structured package declarations against statutory rules under the
Legal Metrology (Packaged Commodities) Rules, 2011 (as amended).
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

RULES_PATH = Path(__file__).parent / "rules.json"

QUANTITY = re.compile(
    r"^\s*(\d+(?:[.,]\d+)?)\s*(mg|g|kg|ml|mL|l|L|cm3|cmA3|pcs?|pieces?|units?)\s*$",
    re.IGNORECASE,
)
CURRENCY = re.compile(
    r"^\s*(?:₹|Rs\.?|INR)\s*\d+(?:[.,]\d{1,2})?\s*$",
    re.IGNORECASE,
)
CONTACT = re.compile(r"(?:\+?\d[\d\s-]{7,}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,})")

FORMAT_HELP: Dict[str, Tuple[str, str]] = {
    "manufacturer": (
        "A meaningful manufacturer/packer/importer identity and address.",
        "Capture the full company name and postal address from the package.",
    ),
    "net_quantity": (
        "A numeric quantity with a unit, for example `800 g`, `1 kg`, or `500 ml`.",
        "Replace words such as `two packets` with the declared numeric quantity and unit.",
    ),
    "mrp": (
        "An MRP amount, for example `₹50`, `Rs. 50`, or `INR 50`.",
        "Capture the printed MRP amount; do not send an amount written only in words.",
    ),
    "date_information": (
        "A visible month/year or date-marking statement, for example `Packed: Aug 2026`.",
        "Capture the manufacture/pack/import date panel from the package.",
    ),
    "consumer_information": (
        "A consumer-care phone number or e-mail address.",
        "Capture the consumer-care panel including phone or e-mail.",
    ),
    "product_name": (
        "A non-empty common or generic product name.",
        "Capture the common/generic commodity name from the pack.",
    ),
}

_RULES_CACHE: Optional[Dict[str, Any]] = None


def load_rules(path: Path = RULES_PATH) -> Dict[str, Any]:
    """Loads the parsed rules dictionary from the specified JSON file."""
    global _RULES_CACHE
    if _RULES_CACHE is None or path != RULES_PATH:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if path == RULES_PATH:
            _RULES_CACHE = data
        return data
    return _RULES_CACHE


def present(v: Any) -> bool:
    """Checks whether a field value was meaningfully provided."""
    return v is not None and str(v).strip().lower() not in {
        "",
        "...",
        "unknown",
        "n/a",
        "not detected",
        "none",
    }


def conf(field: str, item: dict, fallback: float = 0.91) -> float:
    """Extracts confidence score for a specific field, bounded in [0.0, 1.0]."""
    try:
        val = item.get("field_confidence", {}).get(field, fallback)
        return max(0.0, min(1.0, float(val)))
    except (TypeError, ValueError):
        return fallback


def issue(
    field: str,
    reason: str,
    rule: str,
    confidence: float,
    evidence: Optional[str] = None,
    expected: Optional[str] = None,
    recommended_action: Optional[str] = None,
) -> Dict[str, Any]:
    """Constructs a standardized potential issue finding."""
    return {
        "field": field,
        "status": "POTENTIAL_ISSUE",
        "reason": reason,
        "confidence": round(confidence, 2),
        "rule_reference": rule,
        "evidence": evidence,
        "expected": expected,
        "recommended_action": recommended_action,
    }


def conditions_match(when: dict, package: dict) -> bool:
    """Evaluates whether conditional requirement triggers match the package attributes."""
    return all(package.get(k) == v for k, v in when.items())


def parsed_quantity(value: Any) -> Tuple[Optional[float], Optional[str]]:
    """Extracts numeric quantity and normalized unit."""
    if not present(value):
        return None, None
    match = QUANTITY.match(str(value))
    if match:
        return float(match.group(1).replace(",", ".")), match.group(2).lower()
    return None, None


def applies_exception(exc: dict, package: dict) -> bool:
    """Evaluates statutory applicability exemptions (Rule 26)."""
    w = exc.get("when", {})
    if "consumer_type" in w:
        return package.get("consumer_type") == w["consumer_type"]
    if "category_in" in w and package.get("category") not in w["category_in"]:
        return False

    value, unit = parsed_quantity(package.get("net_quantity"))
    if value is None:
        return False

    is_mass = unit in {"mg", "g", "kg"}
    is_volume = unit in {"ml", "l"}

    if w.get("unit_group") == "mass" and not is_mass:
        return False
    if w.get("unit_group") == "mass_or_volume" and not (is_mass or is_volume):
        return False

    # Normalize to kg / L
    normalized = (
        value / 1000 if unit in {"g", "ml"} else value / 1000000 if unit == "mg" else value
    )
    return normalized > w.get("quantity_over", 0)


def valid_format(value: Any, kind: str) -> bool:
    """Checks basic syntactic format for a declaration."""
    t = str(value).strip()
    if kind == "quantity":
        return bool(QUANTITY.match(t))
    if kind == "currency":
        return bool(CURRENCY.match(t))
    if kind == "identity_address":
        return len(t) >= 12
    if kind == "consumer_contact":
        return bool(CONTACT.search(t))
    if kind == "boolean":
        return isinstance(value, bool)
    if kind in {"date_text", "text"}:
        return len(t) > 0
    return True


def evaluate(
    package: Dict[str, Any], rules: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Evaluates a package's structured declarations against Legal Metrology rules.

    Returns:
        dict: Evaluation containing compliance_status, checks, findings, not_assessed,
              and assessment_summary.
    """
    if rules is None:
        rules = load_rules()

    metadata = {k: rules[k] for k in ("rule_set_id", "status", "jurisdiction", "as_of")}

    # 1. Applicability Exceptions (Rule 26)
    for exc in rules.get("applicability_exceptions", []):
        if applies_exception(exc, package):
            return {
                **metadata,
                "compliance_status": exc.get("outcome", "OUT_OF_SCOPE_REVIEW"),
                "decision_basis": "Applicability exception detected; not a legal determination.",
                "assessment_summary": {
                    "checked_fields": 0,
                    "potential_issues": 1,
                    "not_assessed": 0,
                },
                "checks": [],
                "findings": [
                    issue("applicability", exc["reason"], exc["id"], 1.0)
                ],
                "not_assessed": [],
                "review_notes": [],
            }

    # 2. Category Verification
    category_name = package.get("category")
    category = rules.get("categories", {}).get(category_name)
    if not category:
        return {
            **metadata,
            "compliance_status": "NEEDS_REVIEW",
            "decision_basis": "No rule pack is configured for this category.",
            "assessment_summary": {
                "checked_fields": 0,
                "potential_issues": 1,
                "not_assessed": 0,
            },
            "checks": [],
            "findings": [
                issue(
                    "category",
                    f"Unsupported or missing category: '{category_name}'. Select a reviewed rule pack.",
                    "RULESET-SELECTION",
                    1.0,
                    evidence=str(category_name),
                )
            ],
            "not_assessed": [],
            "review_notes": [],
        }

    findings: List[Dict[str, Any]] = []
    checks: List[Dict[str, Any]] = []
    not_assessed: List[Dict[str, Any]] = []
    review_notes: List[str] = []

    # 3. Compile requirements (base declarations + category extra requirements)
    declarations = list(rules.get("base_declarations", []))
    can_assess_absence = package.get("evidence_scope", "structured_record") not in {
        "partial_or_unknown",
        "single_side",
    }

    for requirement in category.get("extra", []):
        if not requirement.get("when") or conditions_match(requirement["when"], package):
            declarations.append(requirement)

    # 4. Evaluate each declaration
    for r in declarations:
        field_name = r["field"]
        value = package.get(field_name)

        if r.get("required") and not present(value):
            if can_assess_absence:
                expected, action = FORMAT_HELP.get(
                    field_name, (r.get("label", field_name), "Review the full declaration panel.")
                )
                findings.append(
                    issue(
                        field_name,
                        f"No value was supplied for {r.get('label', field_name)}; this record cannot demonstrate the declaration is present.",
                        r.get("rule_reference", "LMPC-R6"),
                        conf(field_name, package),
                        None,
                        expected,
                        action,
                    )
                )
            else:
                not_assessed.append(
                    {
                        "field": field_name,
                        "status": "NOT_ASSESSED",
                        "reason": "This image does not establish that all declaration panels were captured; absence cannot be inferred.",
                        "rule_reference": r.get("rule_reference", "LMPC-R6"),
                    }
                )
        elif present(value) and not valid_format(value, r.get("format", "text")):
            expected, action = FORMAT_HELP.get(
                field_name, (r.get("label", field_name), "Review and correct the extracted value.")
            )
            findings.append(
                issue(
                    field_name,
                    f"Observed value `{value}` does not match the configured basic format for {r.get('label', field_name)}.",
                    r.get("rule_reference", "LMPC-R6"),
                    conf(field_name, package, 0.80),
                    str(value),
                    expected,
                    action,
                )
            )
        elif present(value):
            checks.append(
                {
                    "field": field_name,
                    "status": "DETECTED_AND_FORMAT_VALID",
                    "reason": f"{r.get('label', field_name).capitalize()} was supplied and matches the configured basic format check.",
                    "confidence": conf(field_name, package, 1.0),
                    "rule_reference": r.get("rule_reference", "LMPC-R6"),
                    "evidence": str(value),
                }
            )

    status = (
        "NEEDS_REVIEW"
        if findings
        else "INSUFFICIENT_EVIDENCE"
        if not_assessed
        else "NO_POTENTIAL_ISSUE_DETECTED"
    )

    basis = "Automated triage only; not a legal conclusion, enforcement finding, or legal advice."
    if not_assessed:
        basis = "Image coverage is incomplete or unknown; the engine did not infer missing declarations from this image."

    return {
        **metadata,
        "compliance_status": status,
        "decision_basis": basis,
        "assessment_summary": {
            "checked_fields": len(checks),
            "potential_issues": len(findings),
            "not_assessed": len(not_assessed),
        },
        "checks": checks,
        "findings": findings,
        "not_assessed": not_assessed,
        "review_notes": review_notes,
    }
