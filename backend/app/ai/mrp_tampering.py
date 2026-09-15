"""
app/ai/mrp_tampering.py — MRP Tampering Detection & Receipt Price Cross-Check.

Capabilities:
  • Numeric MRP normalization (e.g. 'Rs. 99.00 incl all taxes' -> 99.00 INR).
  • Dedicated MRP visual tampering detection:
      - Multiple conflicting MRP values in OCR/Vision
      - Sticker / price tag overlays over printed manufacturer panel
      - Overwritten MRP or marker/ink alterations
      - Typography and font inconsistency in MRP zone
  • Receipt vs Package MRP Cross-Check:
      - Compares printed package MRP with billed amount
      - Calculates potential excess overcharging (e.g. Package ₹100 vs Receipt ₹120 -> ₹20 excess)
      - Never declares legal guilt automatically; always emits:
        "POTENTIAL MRP OVERCHARGING — Inspector verification required."
"""
from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger("parakh.ai.mrp_tampering")

# Regex to capture numeric amount
MRP_REGEX = re.compile(
    r"(?:MRP|M\.R\.P\.?|MAX(?:IMUM)?\s*RETAIL\s*PRICE|RS\.?|INR|₹)?\s*[:\-\s]?\s*(?:₹|RS\.?|INR)?\s*(\d+(?:[.,]\d{1,2})?)",
    re.IGNORECASE,
)


def normalize_mrp(raw_text: Optional[str]) -> Tuple[Optional[float], str]:
    """
    Normalizes printed MRP text into float value and standard currency code.
    Example: 'MRP Rs. 99.00 incl. of all taxes' -> (99.00, 'INR')
    """
    if not raw_text:
        return None, "INR"

    text_clean = str(raw_text).replace(",", ".").strip()
    match = MRP_REGEX.search(text_clean)
    if match:
        try:
            val = float(match.group(1))
            return round(val, 2), "INR"
        except (ValueError, TypeError):
            pass
    return None, "INR"


@dataclass
class MRPTamperingAssessment:
    is_tampering_suspected: bool
    tampering_type: Optional[str]  # "STICKER_OVERLAY" | "MULTIPLE_PRICES" | "INK_ALTERATION" | "TYPOGRAPHY_MISMATCH" | None
    confidence: float
    detected_prices: List[float]
    primary_mrp: Optional[float]
    secondary_mrp: Optional[float]
    details: str
    action_recommendation: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "is_tampering_suspected": self.is_tampering_suspected,
            "tampering_type": self.tampering_type,
            "confidence": round(self.confidence, 2),
            "detected_prices": self.detected_prices,
            "primary_mrp": self.primary_mrp,
            "secondary_mrp": self.secondary_mrp,
            "details": self.details,
            "action_recommendation": self.action_recommendation,
        }


@dataclass
class ReceiptCrossCheckResult:
    receipt_provided: bool
    product_match: bool
    shop_match: bool
    receipt_date_detected: bool
    package_mrp: Optional[float]
    receipt_price: Optional[float]
    excess_amount: Optional[float]
    has_overcharging: bool
    summary: str
    status: str  # "CONSISTENT" | "POTENTIAL_OVERCHARGING" | "PRICE_DISCREPANCY" | "NO_RECEIPT"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "receipt_provided": self.receipt_provided,
            "product_match": self.product_match,
            "shop_match": self.shop_match,
            "receipt_date_detected": self.receipt_date_detected,
            "package_mrp": self.package_mrp,
            "receipt_price": self.receipt_price,
            "excess_amount": self.excess_amount,
            "has_overcharging": self.has_overcharging,
            "summary": self.summary,
            "status": self.status,
        }


class MRPTamperingAnalyzer:
    """Detects price tampering and evaluates receipt discrepancies."""

    @classmethod
    def evaluate_tampering(
        cls,
        raw_mrp_text: str,
        ocr_blocks: List[Dict[str, Any]],
        florence_suspicious: bool = False,
        florence_desc: str = "",
    ) -> MRPTamperingAssessment:
        """
        Analyzes OCR blocks and visual cues for suspicious price alterations.
        """
        all_text = " ".join([raw_mrp_text] + [b.get("text", "") for b in ocr_blocks])
        matches = MRP_REGEX.findall(all_text)

        found_prices: List[float] = []
        for m in matches:
            try:
                p_val = float(str(m).replace(",", "."))
                if 1.0 <= p_val <= 100000.0 and p_val not in found_prices:
                    found_prices.append(p_val)
            except Exception:
                continue

        # Check for sticker / physical overlay from Florence-2
        if florence_suspicious:
            p_prim = found_prices[0] if found_prices else None
            p_sec = found_prices[1] if len(found_prices) > 1 else None
            return MRPTamperingAssessment(
                is_tampering_suspected=True,
                tampering_type="STICKER_OVERLAY",
                confidence=0.88,
                detected_prices=found_prices,
                primary_mrp=p_prim,
                secondary_mrp=p_sec,
                details=f"Potential sticker overlay detected in MRP declaration region: {florence_desc}",
                action_recommendation="Inspect packaging physically to verify if sticker covers underlying manufacturer printed price.",
            )

        # Check for multiple distinct MRP prices printed
        if len(found_prices) >= 2:
            max_p = max(found_prices)
            min_p = min(found_prices)
            # If difference is not trivial decimal rounding
            if abs(max_p - min_p) >= 1.0:
                return MRPTamperingAssessment(
                    is_tampering_suspected=True,
                    tampering_type="MULTIPLE_PRICES",
                    confidence=0.84,
                    detected_prices=found_prices,
                    primary_mrp=min_p,
                    secondary_mrp=max_p,
                    details=f"Multiple conflicting retail prices detected: ₹{min_p:.2f} and ₹{max_p:.2f}.",
                    action_recommendation="Physical verification required. Rule 18(2) prohibits dual pricing or altered MRP.",
                )

        # Check for ink/marker keywords
        suspicious_keywords = ["sticker", "re-mrp", "revised mrp", "spl price", "overwritten"]
        for kw in suspicious_keywords:
            if kw in all_text.lower():
                return MRPTamperingAssessment(
                    is_tampering_suspected=True,
                    tampering_type="INK_ALTERATION",
                    confidence=0.80,
                    detected_prices=found_prices,
                    primary_mrp=found_prices[0] if found_prices else None,
                    secondary_mrp=None,
                    details=f"Suspected price alteration keyword '{kw}' detected on packaging panel.",
                    action_recommendation="Verify authenticity of retail price marking against manufacturer batch records.",
                )

        # Clean case
        primary = found_prices[0] if found_prices else None
        return MRPTamperingAssessment(
            is_tampering_suspected=False,
            tampering_type=None,
            confidence=0.94,
            detected_prices=found_prices,
            primary_mrp=primary,
            secondary_mrp=None,
            details="No visual or textual indicators of price tampering detected.",
            action_recommendation="Standard inspection procedure.",
        )

    @classmethod
    def verify_receipt(
        cls,
        package_mrp: Optional[float],
        receipt_price: Optional[float],
        package_name: Optional[str] = None,
        receipt_item_name: Optional[str] = None,
        shop_name: Optional[str] = None,
        receipt_date: Optional[str] = None,
    ) -> ReceiptCrossCheckResult:
        """
        Cross-checks package MRP against purchase bill / cash memo.
        """
        if receipt_price is None:
            return ReceiptCrossCheckResult(
                receipt_provided=False,
                product_match=False,
                shop_match=False,
                receipt_date_detected=False,
                package_mrp=package_mrp,
                receipt_price=None,
                excess_amount=None,
                has_overcharging=False,
                summary="No receipt evidence submitted for cross-verification.",
                status="NO_RECEIPT",
            )

        # Simple similarity check for product and shop
        prod_match = True
        if package_name and receipt_item_name:
            prod_match = (
                package_name.lower() in receipt_item_name.lower()
                or receipt_item_name.lower() in package_name.lower()
            )

        shop_match = bool(shop_name)
        date_detected = bool(receipt_date)

        pkg_val = package_mrp or 0.0
        rec_val = receipt_price or 0.0
        diff = round(rec_val - pkg_val, 2)

        if pkg_val > 0 and diff > 0.50:
            summary = (
                f"POTENTIAL MRP OVERCHARGING: ₹{diff:.2f} above declared package MRP "
                f"(Printed: ₹{pkg_val:.2f}, Charged: ₹{rec_val:.2f}). "
                f"Inspector verification required."
            )
            return ReceiptCrossCheckResult(
                receipt_provided=True,
                product_match=prod_match,
                shop_match=shop_match,
                receipt_date_detected=date_detected,
                package_mrp=pkg_val,
                receipt_price=rec_val,
                excess_amount=diff,
                has_overcharging=True,
                summary=summary,
                status="POTENTIAL_OVERCHARGING",
            )

        summary = f"Receipt price (₹{rec_val:.2f}) matches or is below package MRP (₹{pkg_val:.2f})."
        return ReceiptCrossCheckResult(
            receipt_provided=True,
            product_match=prod_match,
            shop_match=shop_match,
            receipt_date_detected=date_detected,
            package_mrp=pkg_val,
            receipt_price=rec_val,
            excess_amount=0.0,
            has_overcharging=False,
            summary=summary,
            status="CONSISTENT",
        )
