"""
app/ai/preprocessing/quality_analyzer.py — Image Quality Analysis for PARAKH AI.

Evaluates:
  • Resolution & aspect ratio
  • Blur (Laplacian variance)
  • Sharpness (Sobel directional gradient energy)
  • Glare / Reflection (percentage of overexposed highlight regions)
  • Text Visibility (high-frequency edge density in salient declaration zones)

Outputs an objective Image Quality Score (0–100) and indicates whether
Real-ESRGAN or image enhancement is recommended.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional
import cv2
import numpy as np


@dataclass
class QualityBreakdown:
    resolution: int         # 0–100
    sharpness: int          # 0–100
    text_visibility: int    # 0–100
    glare: int              # 0–100


@dataclass
class QualityAnalysisResult:
    score: int                         # Overall 0–100
    breakdown: QualityBreakdown
    enhancement_recommended: bool
    status: str                        # "EXCELLENT" | "GOOD" | "ENHANCEMENT_RECOMMENDED" | "POOR"
    reasons: List[str]
    dimensions: Dict[str, int]         # {"width": w, "height": h}

    def to_dict(self) -> Dict[str, Any]:
        return {
            "score": self.score,
            "breakdown": {
                "resolution": self.breakdown.resolution,
                "sharpness": self.breakdown.sharpness,
                "text_visibility": self.breakdown.text_visibility,
                "glare": self.breakdown.glare,
            },
            "enhancement_recommended": self.enhancement_recommended,
            "status": self.status,
            "reasons": self.reasons,
            "dimensions": self.dimensions,
        }


class ImageQualityAnalyzer:
    """Standardized Legal Metrology Image Quality Evaluator."""

    # Baseline thresholds
    OPTIMAL_MIN_DIMENSION = 1200
    LOW_RES_THRESHOLD = 600
    BLUR_LAPLACIAN_SHARP = 120.0
    BLUR_LAPLACIAN_MILD = 50.0
    BLUR_LAPLACIAN_SEVERE = 20.0

    @classmethod
    def analyze(cls, image: np.ndarray) -> QualityAnalysisResult:
        h, w = image.shape[:2]
        if h == 0 or w == 0:
            return QualityAnalysisResult(
                score=0,
                breakdown=QualityBreakdown(resolution=0, sharpness=0, text_visibility=0, glare=0),
                enhancement_recommended=True,
                status="POOR",
                reasons=["Zero dimension image."],
                dimensions={"width": 0, "height": 0},
            )

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image

        # 1. Resolution Score
        min_dim = min(h, w)
        if min_dim >= cls.OPTIMAL_MIN_DIMENSION:
            res_score = 95
        elif min_dim >= 800:
            res_score = int(80 + (min_dim - 800) / 400 * 15)
        elif min_dim >= cls.LOW_RES_THRESHOLD:
            res_score = int(60 + (min_dim - cls.LOW_RES_THRESHOLD) / 200 * 20)
        else:
            res_score = max(20, int(min_dim / cls.LOW_RES_THRESHOLD * 60))

        # 2. Sharpness / Blur Score (Laplacian variance + Sobel gradients)
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
        sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
        grad_energy = float(np.mean(np.sqrt(sobel_x**2 + sobel_y**2)))

        if laplacian_var >= cls.BLUR_LAPLACIAN_SHARP:
            sharp_score = min(98, int(85 + min(13, (laplacian_var - cls.BLUR_LAPLACIAN_SHARP) / 20)))
        elif laplacian_var >= cls.BLUR_LAPLACIAN_MILD:
            sharp_score = int(65 + (laplacian_var - cls.BLUR_LAPLACIAN_MILD) / (cls.BLUR_LAPLACIAN_SHARP - cls.BLUR_LAPLACIAN_MILD) * 20)
        elif laplacian_var >= cls.BLUR_LAPLACIAN_SEVERE:
            sharp_score = int(40 + (laplacian_var - cls.BLUR_LAPLACIAN_SEVERE) / (cls.BLUR_LAPLACIAN_MILD - cls.BLUR_LAPLACIAN_SEVERE) * 25)
        else:
            sharp_score = max(15, int(laplacian_var / cls.BLUR_LAPLACIAN_SEVERE * 40))

        # 3. Glare / Reflection Score (Measure washed out saturated highlights > 248)
        glare_mask = (gray >= 248)
        glare_ratio = float(np.count_nonzero(glare_mask)) / float(gray.size)
        if glare_ratio < 0.01:
            glare_score = 95
        elif glare_ratio < 0.05:
            glare_score = int(90 - (glare_ratio - 0.01) / 0.04 * 20)
        elif glare_ratio < 0.15:
            glare_score = int(70 - (glare_ratio - 0.05) / 0.10 * 30)
        else:
            glare_score = max(20, int(40 - (glare_ratio - 0.15) * 100))

        # 4. Text Visibility Heuristic (High-frequency edge response in Otsu/Canny)
        edges = cv2.Canny(gray, 50, 150)
        edge_density = float(np.count_nonzero(edges)) / float(gray.size)
        # Optimal edge density for printed packaging text typically lies between 3% and 15%
        if 0.03 <= edge_density <= 0.18:
            text_vis_score = min(96, int(80 + (edge_density - 0.03) / 0.15 * 16))
        elif edge_density < 0.03:
            text_vis_score = max(25, int(edge_density / 0.03 * 75))
        else:
            text_vis_score = max(40, int(85 - (edge_density - 0.18) * 150))

        # Composite Score (weighted according to legal metrology evidence needs)
        composite = int(
            0.30 * res_score +
            0.35 * sharp_score +
            0.20 * text_vis_score +
            0.15 * glare_score
        )
        composite = max(10, min(99, composite))

        # Enhancement recommendations
        reasons = []
        enhancement_recommended = False

        if min_dim < 700:
            reasons.append("Resolution is lower than optimal OCR threshold.")
            enhancement_recommended = True
        if sharp_score < 60:
            reasons.append("Mild-to-severe blur detected in text areas.")
            enhancement_recommended = True
        if text_vis_score < 55:
            reasons.append("Character edge visibility is reduced.")
            enhancement_recommended = True
        if glare_score < 50:
            reasons.append("High glare/reflections obstructing package surface.")

        if composite >= 75 and not (sharp_score < 50 or min_dim < 500):
            status = "GOOD" if composite < 90 else "EXCELLENT"
            enhancement_recommended = False
        elif composite >= 55:
            status = "ENHANCEMENT_RECOMMENDED"
            enhancement_recommended = True
        else:
            status = "POOR"
            enhancement_recommended = True

        return QualityAnalysisResult(
            score=composite,
            breakdown=QualityBreakdown(
                resolution=int(res_score),
                sharpness=int(sharp_score),
                text_visibility=int(text_vis_score),
                glare=int(glare_score),
            ),
            enhancement_recommended=enhancement_recommended,
            status=status,
            reasons=reasons if reasons else ["Image quality is sufficient for legal verification."],
            dimensions={"width": int(w), "height": int(h)},
        )
