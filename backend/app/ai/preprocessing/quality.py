"""
preprocessing/quality.py — Image quality checks.
Implements blur detection (Laplacian variance) and brightness analysis.
"""
from dataclasses import dataclass

import cv2
import numpy as np

from app.ai.config import (
    BLUR_THRESHOLD,
    BLUR_THRESHOLD_MILD,
    BLUR_THRESHOLD_SEVERE,
    BRIGHTNESS_LOW_THRESHOLD,
    BRIGHTNESS_HIGH_THRESHOLD,
    MIN_IMAGE_DIMENSION,
    MIN_SHORT_EDGE,
    MAX_UPSCALE_FACTOR,
)


@dataclass
class QualityReport:
    blur_score: float         # Laplacian variance; higher = sharper
    brightness_mean: float    # Mean pixel value of grayscale image
    is_blurry: bool           # True if image lacks sharpness (either mild or severe)
    is_dark: bool
    is_overexposed: bool
    is_small: bool = False    # True if resolution or text height is too small for accurate OCR
    is_a_little_blurry: bool = False  # True if soft focus / minor motion blur
    is_severely_blurry: bool = False  # True if severe defocus or heavy blur
    width: int = 0
    height: int = 0
    recommended_scale: float = 1.0    # Scale factor recommended to enlarge small images
    gradient_energy: float = 0.0

    @property
    def needs_sharpening(self) -> bool:
        return self.is_blurry or self.is_a_little_blurry or self.is_severely_blurry

    @property
    def needs_enlargement(self) -> bool:
        return self.is_small and self.recommended_scale > 1.05

    @property
    def needs_clahe(self) -> bool:
        return self.is_dark

    def __str__(self) -> str:
        flags = []
        if self.is_severely_blurry:
            flags.append("SEVERELY_BLURRY")
        elif self.is_a_little_blurry or self.is_blurry:
            flags.append("A_LITTLE_BLURRY")
        if self.is_small:
            flags.append(f"SMALL(upscale={self.recommended_scale:.2f}x)")
        if self.is_dark:
            flags.append("DARK")
        if self.is_overexposed:
            flags.append("OVEREXPOSED")
        status = ", ".join(flags) if flags else "OK"
        return (
            f"QualityReport(dims={self.width}x{self.height}, "
            f"blur={self.blur_score:.1f}, "
            f"brightness={self.brightness_mean:.1f}, "
            f"status={status})"
        )


def check_quality(image: np.ndarray) -> QualityReport:
    """
    Analyse image quality: sharpness, blur tiers, brightness, and dimensions.

    Args:
        image: BGR numpy array.

    Returns:
        QualityReport with blur score, brightness mean, dimension checks, and flags.
    """
    h, w = image.shape[:2]
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # 1. Blur evaluation: Laplacian variance
    laplacian = cv2.Laplacian(gray, cv2.CV_64F)
    blur_score = float(laplacian.var())

    # 2. Gradient energy for directional edge response
    sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
    sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
    grad_energy = float(np.mean(np.sqrt(sobel_x**2 + sobel_y**2)))

    # Blur classifications
    is_severely_blurry = (blur_score < BLUR_THRESHOLD_SEVERE) or (grad_energy < 4.0)
    is_a_little_blurry = (
        not is_severely_blurry and (blur_score < BLUR_THRESHOLD_MILD or grad_energy < 9.5)
    )
    is_blurry = is_severely_blurry or is_a_little_blurry or (blur_score < BLUR_THRESHOLD)

    # 3. Brightness evaluation
    brightness_mean = float(gray.mean())
    is_dark = brightness_mean < BRIGHTNESS_LOW_THRESHOLD
    is_overexposed = brightness_mean > BRIGHTNESS_HIGH_THRESHOLD

    # 4. Dimension & Resolution evaluation
    longest = max(h, w)
    shortest = min(h, w)
    scale_longest = MIN_IMAGE_DIMENSION / max(1, longest)
    scale_shortest = MIN_SHORT_EDGE / max(1, shortest)
    ideal_scale = max(scale_longest, scale_shortest)

    if ideal_scale > 1.05:
        is_small = True
        recommended_scale = round(min(MAX_UPSCALE_FACTOR, ideal_scale), 3)
    else:
        is_small = False
        recommended_scale = 1.0

    return QualityReport(
        blur_score=blur_score,
        brightness_mean=brightness_mean,
        is_blurry=is_blurry,
        is_dark=is_dark,
        is_overexposed=is_overexposed,
        is_small=is_small,
        is_a_little_blurry=is_a_little_blurry,
        is_severely_blurry=is_severely_blurry,
        width=w,
        height=h,
        recommended_scale=recommended_scale,
        gradient_energy=grad_energy,
    )
