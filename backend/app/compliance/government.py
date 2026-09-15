"""PARAKH AI: Offline Government Guidelines Engine (FSSAI / DCA / BIS).

Adapted from Member 2's reference government engine.
Evaluates declarations against official Department of Consumer Affairs,
FSSAI Food Safety regulations, and BIS standards.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from app.compliance.engine import present, valid_format

GUIDELINES_PATH = Path(__file__).parent / "government_guidelines.json"
REGISTRY_PATH = Path(__file__).parent / "offline_registry.json"

FSSAI = re.compile(r"^\d{14}$")
BIS_ID = re.compile(r"^(?:CM/L[-:/ ]?\d{6,}|R[-:/ ]?\d{6,})$", re.IGNORECASE)

_GUIDANCE_CACHE: Optional[Dict[str, Any]] = None
_REGISTRY_CACHE: Optional[Dict[str, Any]] = None


def load_guidance(path: Path = GUIDELINES_PATH) -> Dict[str, Any]:
    global _GUIDANCE_CACHE
    if _GUIDANCE_CACHE is None or path != GUIDELINES_PATH:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if path == GUIDELINES_PATH:
            _GUIDANCE_CACHE = data
        return data
    return _GUIDANCE_CACHE


def load_registry(path: Path = REGISTRY_PATH) -> Dict[str, Any]:
    global _REGISTRY_CACHE
    if _REGISTRY_CACHE is None or path != REGISTRY_PATH:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if path == REGISTRY_PATH:
            _REGISTRY_CACHE = data
        return data
    return _REGISTRY_CACHE


def valid_guideline_format(value: Any, kind: str) -> bool:
    if kind == "fssai_license":
        return bool(FSSAI.match(str(value).strip()))
    if kind == "veg_symbol":
        return str(value).strip().upper() in {
            "VEG",
            "NON_VEG",
            "NON-VEG",
            "VEGETARIAN",
            "NON-VEGETARIAN",
        }
    if kind == "bis_scheme":
        return str(value).strip().upper() in {"ISI", "CRS"}
    if kind == "bis_id":
        return bool(BIS_ID.match(str(value).strip()))
    return valid_format(value, kind)


def condition_ok(item: dict, package: dict) -> bool:
    return all(package.get(k) == v for k, v in item.get("when", {}).items())


def rule_result(item: dict, package: dict) -> Dict[str, Any]:
    field = item["field"]
    value = package.get(field)
    expected = {
        "fssai_license": "14-digit FSSAI licence/registration number",
        "veg_symbol": "VEG or NON_VEG declaration",
        "bis_scheme": "BIS scheme: ISI or CRS",
        "bis_id": "BIS CM/L licence number or CRS R-number",
    }.get(item.get("format", ""), item.get("label", field))
    action = f"Verify the package declaration against {item['reference']} and correct or capture the missing information."

    if not present(value):
        return {
            "field": field,
            "status": "POTENTIAL_ISSUE",
            "reason": f"No value was supplied for {item.get('label', field)}.",
            "rule_reference": item["reference"],
            "evidence": None,
            "expected": expected,
            "recommended_action": action,
        }

    if not valid_guideline_format(value, item.get("format", "text")):
        return {
            "field": field,
            "status": "POTENTIAL_ISSUE",
            "reason": f"Observed value `{value}` does not meet this offline guideline's basic format check.",
            "rule_reference": item["reference"],
            "evidence": str(value),
            "expected": expected,
            "recommended_action": action,
        }

    return {
        "field": field,
        "status": "GUIDELINE_CHECK_PASSED",
        "reason": f"{item.get('label', field).capitalize()} is present and matches the configured basic format.",
        "rule_reference": item["reference"],
        "evidence": str(value),
        "expected": expected,
    }


def registry_check(
    package: dict, registry: dict
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    checks: List[Dict[str, Any]] = []
    findings: List[Dict[str, Any]] = []
    limitations: List[Dict[str, Any]] = []

    if package.get("category") in {"Packaged Food", "Beverages"}:
        number = str(package.get("fssai_license_number", "")).strip()
        records = registry.get("fssai_licences", [])
        if not records:
            limitations.append(
                {
                    "type": "OFFLINE_FSSAI_REGISTRY_NOT_LOADED",
                    "message": "FSSAI number format was checked, but licence status cannot be confirmed until an approved offline FoSCoS snapshot is imported.",
                }
            )
        elif any(
            str(r.get("license_number")) == number
            and str(r.get("status", "ACTIVE")).upper() == "ACTIVE"
            for r in records
        ):
            checks.append(
                {
                    "field": "fssai_license_number",
                    "status": "OFFLINE_REGISTRY_MATCHED",
                    "reason": "The supplied FSSAI licence number matches an active record in the approved offline snapshot.",
                    "rule_reference": "FSSAI-FoSCoS-OFFLINE-SNAPSHOT",
                    "evidence": number,
                }
            )
        else:
            findings.append(
                {
                    "field": "fssai_license_number",
                    "status": "POTENTIAL_ISSUE",
                    "reason": "No active matching FSSAI record was found in the loaded offline snapshot; check snapshot currency and licence details.",
                    "rule_reference": "FSSAI-FoSCoS-OFFLINE-SNAPSHOT",
                    "evidence": number or None,
                }
            )

    if package.get("bis_required") is True:
        number = str(package.get("bis_license_number", "")).strip()
        records = registry.get("bis_licences", [])
        if not records:
            limitations.append(
                {
                    "type": "OFFLINE_BIS_REGISTRY_NOT_LOADED",
                    "message": "BIS identifier format was checked, but live validity cannot be confirmed until an approved offline BIS snapshot is imported.",
                }
            )
        elif any(
            str(r.get("license_number", " ")).lower() == number.lower()
            and str(r.get("status", "ACTIVE")).upper() == "ACTIVE"
            for r in records
        ):
            checks.append(
                {
                    "field": "bis_license_number",
                    "status": "OFFLINE_REGISTRY_MATCHED",
                    "reason": "The supplied BIS identifier matches an active record in the approved offline snapshot.",
                    "rule_reference": "BIS-CARE-OFFLINE-SNAPSHOT",
                    "evidence": number,
                }
            )
        else:
            findings.append(
                {
                    "field": "bis_license_number",
                    "status": "POTENTIAL_ISSUE",
                    "reason": "No active matching BIS record was found in the loaded offline snapshot; check snapshot currency and licence details.",
                    "rule_reference": "BIS-CARE-OFFLINE-SNAPSHOT",
                    "evidence": number or None,
                }
            )

    return checks, findings, limitations


def evaluate_government_guidance(
    package: Dict[str, Any],
    guidance: Optional[Dict[str, Any]] = None,
    registry: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Evaluates packaged commodities against Department of Consumer Affairs, FSSAI, and BIS guidance."""
    if guidance is None:
        guidance = load_guidance()
    if registry is None:
        registry = load_registry()

    required = list(guidance.get("legal_metrology", []))
    if package.get("category") in {"Packaged Food", "Beverages"}:
        required += guidance.get("food_fssai", [])
    if package.get("bis_required") is True:
        required += guidance.get("bis", [])

    rows = [rule_result(r, package) for r in required if condition_ok(r, package)]
    passed = [r for r in rows if r["status"] == "GUIDELINE_CHECK_PASSED"]
    findings = [r for r in rows if r["status"] == "POTENTIAL_ISSUE"]

    registry_checks, registry_findings, limitations = registry_check(package, registry)
    passed += registry_checks
    findings += registry_findings

    return {
        "guidance_version": guidance.get("version"),
        "guidance_status": guidance.get("status"),
        "guidance_sources": guidance.get("sources"),
        "guideline_checks": passed,
        "guideline_findings": findings,
        "verification_limitations": limitations,
    }
