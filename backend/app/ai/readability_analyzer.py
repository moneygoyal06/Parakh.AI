"""
app/ai/readability_analyzer.py — Font Size and Readability Analysis for Legal Metrology.

Implements the SIH statutory requirement for character height and readability evaluation:
  • Text visibility & high-frequency edge definition
  • Character size relative to image / display panel
  • Local text-to-background contrast ratio
  • Blur and obstruction detection
  • Status: PASS | REVIEW | INSUFFICIENT_IMAGE
  • Clear advisory: "Potential readability issue — inspector verification required."
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional
import cv2
import numpy as np

logger = logging.getLogger("parakh.ai.readability")


@dataclass
class ReadabilityResult:
    status: str                 # "PASS" | "REVIEW" | "INSUFFICIENT_IMAGE"
    score: int                  # 0–100
    estimated_char_height_px: float
    estimated_char_height_mm: Optional[float]
    contrast_ratio: float       # Michelson or Weber contrast
    text_clarity: str           # "Clear" | "Moderate" | "Degraded" | "Indistinct"
    obstruction_detected: bool
    summary: str
    reasons: List[str]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "score": self.score,
            "estimated_char_height_px": round(self.estimated_char_height_px, 1),
            "estimated_char_height_mm": round(self.estimated_char_height_mm, 2) if self.estimated_char_height_mm else None,
            "contrast_ratio": round(self.contrast_ratio, 2),
            "text_clarity": self.text_clarity,
            "obstruction_detected": self.obstruction_detected,
            "summary": self.summary,
            "reasons": self.reasons,
        }


class ReadabilityAnalyzer:
    """Analyzes character size, contrast, and visual legibility in declaration regions."""

    @classmethod
    def evaluate_region(
        cls,
        image_or_crop: np.ndarray,
        field_name: str = "declaration",
        dpi: float = 150.0,
    ) -> ReadabilityResult:
        """
        Evaluates legibility of a text crop or declaration region.
        """
        if image_or_crop is None or image_or_crop.size == 0:
            return ReadabilityResult(
                status="INSUFFICIENT_IMAGE",
                score=0,
                estimated_char_height_px=0.0,
                estimated_char_height_mm=None,
                contrast_ratio=1.0,
                text_clarity="Indistinct",
                obstruction_detected=True,
                summary="Insufficient image data for readability evaluation.",
                reasons=["Empty or unreadable region."],
            )

        h, w = image_or_crop.shape[:2]
        gray = cv2.cvtColor(image_or_crop, cv2.COLOR_BGR2GRAY) if len(image_or_crop.shape) == 3 else image_or_crop

        if h < 20 or w < 30:
            return ReadabilityResult(
                status="INSUFFICIENT_IMAGE",
                score=30,
                estimated_char_height_px=float(h * 0.5),
                estimated_char_height_mm=None,
                contrast_ratio=1.1,
                text_clarity="Degraded",
                obstruction_detected=False,
                summary="Image crop resolution is too low for reliable font size measurement.",
                reasons=["Crop area smaller than minimum analysis threshold."],
            )

        # 1. Text contrast (Michelson contrast = (Imax - Imin) / (Imax + Imin))
        p95 = float(np.percentile(gray, 95))
        p5 = float(np.percentile(gray, 5))
        contrast = (p95 - p5) / max(1.0, (p95 + p5))

        # 2. Binarization & Connected Component Character Height estimation
        _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)

        char_heights = []
        for i in range(1, num_labels):
            cw = stats[i, cv2.CC_STAT_WIDTH]
            ch = stats[i, cv2.CC_STAT_HEIGHT]
            carea = stats[i, cv2.CC_STAT_AREA]
            # Heuristic for valid character component
            if ch >= 5 and ch <= (h * 0.85) and cw >= 3 and carea >= 10:
                char_heights.append(ch)

        if char_heights:
            median_char_h = float(np.median(char_heights))
        else:
            median_char_h = float(h * 0.35)

        # Estimate mm based on standard 150-300 dpi mobile capture
        est_mm = (median_char_h / dpi) * 25.4

        # 3. Blur / edge sharpness inside crop
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())

        # 4. Obstruction check (high concentration of specular glare or solid occlusion)
        glare_ratio = float(np.count_nonzero(gray > 250)) / float(gray.size)
        dark_occlusion_ratio = float(np.count_nonzero(gray < 10)) / float(gray.size)
        obstruction = glare_ratio > 0.15 or dark_occlusion_ratio > 0.35

        reasons = []
        score = 85

        if contrast < 0.30:
            score -= 25
            reasons.append(f"Low visual contrast between printed {field_name} and background.")
        if median_char_h < 12:
            score -= 25
            reasons.append(f"Printed characters appear small ({median_char_h:.1f}px).")
        if laplacian_var < 35.0:
            score -= 20
            reasons.append("Character edges exhibit optical softness or motion blur.")
        if obstruction:
            score -= 25
            reasons.append("Potential glare or physical occlusion obstructing declaration.")

        score = max(10, min(99, score))

        if score >= 75 and not reasons:
            status = "PASS"
            clarity = "Clear"
            summary = f"Statutory {field_name} text is legible with distinct contrast and character definition."
        elif score >= 50:
            status = "REVIEW"
            clarity = "Moderate"
            summary = f"Potential readability issue on {field_name} — inspector verification required."
        else:
            status = "REVIEW" if not obstruction else "INSUFFICIENT_IMAGE"
            clarity = "Degraded" if not obstruction else "Indistinct"
            summary = f"Low legibility on {field_name}. Potential readability issue — inspector verification required."

        return ReadabilityResult(
            status=status,
            score=score,
            estimated_char_height_px=median_char_h,
            estimated_char_height_mm=est_mm if est_mm > 0 else None,
            contrast_ratio=contrast,
            text_clarity=clarity,
            obstruction_detected=obstruction,
            summary=summary,
            reasons=reasons if reasons else ["Character geometry complies with general readability criteria."],
        )
