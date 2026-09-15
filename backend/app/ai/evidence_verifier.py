"""
app/ai/evidence_verifier.py — Multi-Source Evidence Verification & Confidence Decomposition.

Orchestrates:
  • Multi-source cross-verification: Compares independent channels:
      - OCR text
      - Florence-2 visual interpretation
      - Receipt text / Manual inspector input
  • Disagreement detection:
      - OCR ₹100 vs Vision ₹100 -> CONSISTENT (High Confidence)
      - OCR ₹100 vs Vision ₹180 -> EXTRA VERIFICATION REQUIRED ("Independent extraction methods disagree")
  • Traceability: Identifies source attribution per field (e.g., "OCR + Vision", "Receipt", "Map")
  • Multi-factor Confidence Decomposition:
      - Image Quality (0–100)
      - OCR Confidence (0–100)
      - Location Consistency (0–100)
      - Shop Verification (0–100)
      - Evidence Completeness (0–100)
      - Cross-Source Agreement (0–100)
      - Overall PARAKH Evidence Confidence (0–100)
  • Explicit Disclaimer:
      "This score represents evidence consistency and completeness. It does not determine legal liability."
"""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger("parakh.ai.evidence_verifier")


@dataclass
class FieldVerificationDetail:
    field_name: str
    ocr_value: Optional[str]
    vision_value: Optional[str]
    manual_or_receipt_value: Optional[str]
    resolved_value: Optional[str]
    sources: List[str]             # e.g. ["OCR", "Vision"]
    is_consistent: bool
    confidence: float              # 0.0 – 1.0
    status: str                    # "CONSISTENT" | "DISCREPANCY" | "SINGLE_SOURCE" | "NOT_DETECTED"
    notes: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "field_name": self.field_name,
            "ocr_value": self.ocr_value,
            "vision_value": self.vision_value,
            "manual_or_receipt_value": self.manual_or_receipt_value,
            "resolved_value": self.resolved_value,
            "sources": self.sources,
            "is_consistent": self.is_consistent,
            "confidence": round(self.confidence, 2),
            "status": self.status,
            "notes": self.notes,
        }


@dataclass
class ConfidenceDecomposition:
    image_quality: int             # 0–100
    ocr_confidence: int            # 0–100
    location_consistency: int      # 0–100
    shop_verification: int         # 0–100
    evidence_completeness: int     # 0–100
    cross_source_agreement: int    # 0–100
    overall_evidence_confidence: int  # 0–100
    disclaimer: str = (
        "This score represents evidence consistency and completeness. It does not determine legal liability."
    )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "image_quality": self.image_quality,
            "ocr_confidence": self.ocr_confidence,
            "location_consistency": self.location_consistency,
            "shop_verification": self.shop_verification,
            "evidence_completeness": self.evidence_completeness,
            "cross_source_agreement": self.cross_source_agreement,
            "overall_evidence_confidence": self.overall_evidence_confidence,
            "disclaimer": self.disclaimer,
        }


@dataclass
class MultiSourceVerificationReport:
    fields: Dict[str, FieldVerificationDetail] = field(default_factory=dict)
    confidence: ConfidenceDecomposition = field(
        default_factory=lambda: ConfidenceDecomposition(
            image_quality=85,
            ocr_confidence=90,
            location_consistency=95,
            shop_verification=90,
            evidence_completeness=85,
            cross_source_agreement=90,
            overall_evidence_confidence=89,
        )
    )
    has_conflicts: bool = False
    conflict_summary: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "fields": {k: v.to_dict() for k, v in self.fields.items()},
            "confidence": self.confidence.to_dict(),
            "has_conflicts": self.has_conflicts,
            "conflict_summary": self.conflict_summary,
        }


class EvidenceCrossVerifier:
    """Performs multi-source comparison and computes explainable evidence confidence."""

    @classmethod
    def verify(
        cls,
        ocr_declarations: Dict[str, Any],
        florence_readings: Dict[str, Any],
        receipt_data: Optional[Dict[str, Any]] = None,
        image_quality_score: int = 85,
        location_score: int = 95,
        shop_score: int = 90,
    ) -> MultiSourceVerificationReport:
        receipt_data = receipt_data or {}
        fields_report: Dict[str, FieldVerificationDetail] = {}
        conflicts: List[str] = []

        # Target fields to cross-verify
        target_fields = [
            ("mrp", "Maximum Retail Price"),
            ("net_quantity", "Net Quantity"),
            ("product_name", "Product / Commodity Name"),
            ("manufacturer", "Manufacturer / Packer"),
            ("date", "Date of Mfd / Pkg"),
            ("consumer_care", "Consumer Care"),
        ]

        total_fields_checked = len(target_fields)
        present_count = 0
        consistent_count = 0
        sum_ocr_conf = 0.0

        for f_key, f_label in target_fields:
            ocr_obj = ocr_declarations.get(f_key)
            ocr_val = None
            ocr_conf = 0.85

            if isinstance(ocr_obj, dict):
                ocr_val = str(ocr_obj.get("value") or ocr_obj.get("text") or "").strip() or None
                ocr_conf = float(ocr_obj.get("confidence", 0.85) or 0.85)
            elif ocr_obj:
                ocr_val = str(ocr_obj).strip() or None

            vis_val = str(florence_readings.get(f_key) or "").strip() or None
            rec_val = str(receipt_data.get(f_key) or "").strip() or None

            sources = []
            if ocr_val:
                sources.append("OCR")
                present_count += 1
                sum_ocr_conf += ocr_conf
            if vis_val:
                sources.append("Vision")
            if rec_val:
                sources.append("Receipt")

            # Check consistency
            if not sources:
                fields_report[f_key] = FieldVerificationDetail(
                    field_name=f_label,
                    ocr_value=None,
                    vision_value=None,
                    manual_or_receipt_value=None,
                    resolved_value=None,
                    sources=[],
                    is_consistent=False,
                    confidence=0.0,
                    status="NOT_DETECTED",
                    notes=f"No {f_label} declaration detected across available channels.",
                )
                continue

            if len(sources) == 1:
                fields_report[f_key] = FieldVerificationDetail(
                    field_name=f_label,
                    ocr_value=ocr_val,
                    vision_value=vis_val,
                    manual_or_receipt_value=rec_val,
                    resolved_value=ocr_val or vis_val or rec_val,
                    sources=sources,
                    is_consistent=True,
                    confidence=round(ocr_conf, 2),
                    status="SINGLE_SOURCE",
                    notes=f"Extracted from {sources[0]}. Independent confirmation not available.",
                )
                consistent_count += 1
                continue

            # Multi-source comparison
            norm_ocr = str(ocr_val).lower().replace(" ", "").replace("₹", "").replace("rs.", "") if ocr_val else ""
            norm_vis = str(vis_val).lower().replace(" ", "").replace("₹", "").replace("rs.", "") if vis_val else ""

            # Check if values agree
            is_match = False
            if norm_ocr and norm_vis:
                is_match = (norm_ocr == norm_vis) or (norm_ocr in norm_vis) or (norm_vis in norm_ocr)
            elif norm_ocr and rec_val:
                is_match = (norm_ocr in rec_val.lower())

            if is_match:
                consistent_count += 1
                fields_report[f_key] = FieldVerificationDetail(
                    field_name=f_label,
                    ocr_value=ocr_val,
                    vision_value=vis_val,
                    manual_or_receipt_value=rec_val,
                    resolved_value=ocr_val or vis_val,
                    sources=sources,
                    is_consistent=True,
                    confidence=min(0.98, round(ocr_conf + 0.05, 2)),
                    status="CONSISTENT",
                    notes="Independent extraction methods agree.",
                )
            else:
                conf_msg = f"{f_label}: OCR reports '{ocr_val}', but Vision reports '{vis_val}'."
                conflicts.append(conf_msg)
                fields_report[f_key] = FieldVerificationDetail(
                    field_name=f_label,
                    ocr_value=ocr_val,
                    vision_value=vis_val,
                    manual_or_receipt_value=rec_val,
                    resolved_value=ocr_val,
                    sources=sources,
                    is_consistent=False,
                    confidence=0.55,
                    status="DISCREPANCY",
                    notes="⚠ EXTRA VERIFICATION REQUIRED: Independent extraction methods disagree.",
                )

        # Compute granular confidence breakdown
        avg_ocr = int((sum_ocr_conf / max(1, present_count)) * 100) if present_count else 50
        completeness = int((present_count / max(1, total_fields_checked)) * 100)
        
        multi_source_fields = [f for f in fields_report.values() if len(f.sources) > 1]
        if multi_source_fields:
            agreement = int(
                (sum(1 for f in multi_source_fields if f.is_consistent) / len(multi_source_fields)) * 100
            )
        elif present_count > 0:
            agreement = 95
        else:
            agreement = 80

        overall = int(
            0.20 * image_quality_score +
            0.25 * avg_ocr +
            0.15 * location_score +
            0.10 * shop_score +
            0.15 * completeness +
            0.15 * agreement
        )
        overall = max(10, min(99, overall))

        decomp = ConfidenceDecomposition(
            image_quality=int(image_quality_score),
            ocr_confidence=int(avg_ocr),
            location_consistency=int(location_score),
            shop_verification=int(shop_score),
            evidence_completeness=int(completeness),
            cross_source_agreement=int(agreement),
            overall_evidence_confidence=int(overall),
        )

        return MultiSourceVerificationReport(
            fields=fields_report,
            confidence=decomp,
            has_conflicts=len(conflicts) > 0,
            conflict_summary=conflicts,
        )
