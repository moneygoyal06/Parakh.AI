"""
app/services/pattern_detector.py — Cross-Product Pattern Detection for Supply/Batch Inspections.

Analyzes correlations across scanned batch commodities:
  • Manufacturer clustering (e.g. 17 products belong to the same manufacturer)
  • Recurring statutory violation types (e.g. 9 have MRP-related inconsistencies)
  • Repeated packaging / readability / date labeling defects
  • Emits neutral, non-conclusory advisories:
    "Recurring compliance concern detected."
    (Never concludes bad faith or illegal intent; strictly provides investigative prioritization)
"""
from __future__ import annotations

import logging
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

logger = logging.getLogger("parakh.services.pattern_detector")


@dataclass
class RecurringPattern:
    pattern_type: str              # "MANUFACTURER_CLUSTER" | "RECURRING_VIOLATION" | "REPEATED_DISCREPANCY"
    title: str
    description: str
    affected_product_ids: List[str]
    affected_count: int
    severity: str                  # "HIGH" | "MEDIUM" | "INFO"
    recommendation: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "pattern_type": self.pattern_type,
            "title": self.title,
            "description": self.description,
            "affected_product_ids": self.affected_product_ids,
            "affected_count": self.affected_count,
            "severity": self.severity,
            "recommendation": self.recommendation,
        }


@dataclass
class BatchPatternSummary:
    has_recurring_patterns: bool
    patterns: List[RecurringPattern] = field(default_factory=list)
    top_affected_manufacturer: Optional[str] = None
    common_violation_category: Optional[str] = None
    neutral_advisory: str = "Standard batch distribution."

    def to_dict(self) -> Dict[str, Any]:
        return {
            "has_recurring_patterns": self.has_recurring_patterns,
            "patterns": [p.to_dict() for p in self.patterns],
            "top_affected_manufacturer": self.top_affected_manufacturer,
            "common_violation_category": self.common_violation_category,
            "neutral_advisory": self.neutral_advisory,
        }


class BatchPatternDetector:
    """Analyzes relationships and recurring anomalies across consignment products."""

    @classmethod
    def analyze_batch(cls, products_data: List[Dict[str, Any]]) -> BatchPatternSummary:
        """
        Analyzes a list of product records from a consignment.
        """
        if not products_data or len(products_data) < 2:
            return BatchPatternSummary(has_recurring_patterns=False)

        manufacturer_counts: Counter = Counter()
        mfg_to_products: Dict[str, List[str]] = defaultdict(list)
        mfg_to_issues: Dict[str, List[str]] = defaultdict(list)

        issue_counts: Counter = Counter()
        issue_to_products: Dict[str, List[str]] = defaultdict(list)

        for p in products_data:
            pid = p.get("product_id") or "UNKNOWN"
            declarations = p.get("declarations") or {}
            mfg_obj = declarations.get("manufacturer") or {}
            mfg_name = (
                mfg_obj.get("value") if isinstance(mfg_obj, dict) else str(mfg_obj or "")
            )
            mfg_clean = mfg_name.strip().upper() if mfg_name else "UNKNOWN_MANUFACTURER"

            findings = p.get("findings") or []
            if mfg_clean != "UNKNOWN_MANUFACTURER":
                manufacturer_counts[mfg_clean] += 1
                mfg_to_products[mfg_clean].append(pid)

            for f in findings:
                f_title = f.get("title") or f.get("type") or "Declaration Issue"
                f_sev = str(f.get("severity", "medium")).lower()
                issue_counts[f_title] += 1
                issue_to_products[f_title].append(pid)
                if mfg_clean != "UNKNOWN_MANUFACTURER":
                    mfg_to_issues[mfg_clean].append(f_title)

        patterns: List[RecurringPattern] = []

        # 1. Manufacturer Clustering Pattern
        for mfg, count in manufacturer_counts.most_common(3):
            if count >= 2:
                issues_for_mfg = len(mfg_to_issues[mfg])
                patterns.append(
                    RecurringPattern(
                        pattern_type="MANUFACTURER_CLUSTER",
                        title="Manufacturer Packaging Cluster",
                        description=(
                            f"{count} scanned products originate from '{mfg.title()}'. "
                            f"{issues_for_mfg} statutory observation(s) noted."
                        ),
                        affected_product_ids=mfg_to_products[mfg],
                        affected_count=count,
                        severity="HIGH" if issues_for_mfg >= 2 else "MEDIUM",
                        recommendation="Sample audit remaining batches from this manufacturer to verify consistency.",
                    )
                )

        # 2. Recurring Specific Statutory Issue Pattern
        for issue_title, count in issue_counts.most_common(3):
            if count >= 2:
                patterns.append(
                    RecurringPattern(
                        pattern_type="RECURRING_VIOLATION",
                        title="Recurring Compliance Concern Detected",
                        description=f"{count} products share the same observation: '{issue_title}'.",
                        affected_product_ids=issue_to_products[issue_title],
                        affected_count=count,
                        severity="HIGH" if "mrp" in issue_title.lower() or "quantity" in issue_title.lower() else "MEDIUM",
                        recommendation="Focus physical sampling on this specific statutory declaration defect.",
                    )
                )

        has_patterns = len(patterns) > 0
        top_mfg = manufacturer_counts.most_common(1)[0][0].title() if manufacturer_counts else None
        common_issue = issue_counts.most_common(1)[0][0] if issue_counts else None

        advisory = "Standard consignment distribution."
        if has_patterns:
            advisory = (
                f"Recurring compliance concern detected: Multiple commodities exhibit systematic "
                f"patterns requiring prioritized field sampling."
            )

        return BatchPatternSummary(
            has_recurring_patterns=has_patterns,
            patterns=patterns,
            top_affected_manufacturer=top_mfg,
            common_violation_category=common_issue,
            neutral_advisory=advisory,
        )
