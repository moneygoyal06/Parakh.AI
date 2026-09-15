"""
preprocessing/enhancement.py — Advanced image enhancement & auto-enlargement.

Features:
  • Smart Enlarge / Super-Resolution: Upscales low-resolution images and small text
    using Lanczos-4 interpolation with edge-crisping unsharp restoration.
  • Multi-Scale Adaptive Deblurring: Deblurs both mildly blurry ("a little blurry")
    and severely blurry packaging images without halo artifacts.
  • LAB CLAHE: Enhances low-contrast, faint, or dot-matrix printed text.
  • Safe for OCR: Preserves geometry, never prematurely binarizes or introduces artifacts.
"""
from __future__ import annotations

import logging
from typing import Tuple, List, Optional
import cv2
import numpy as np

from app.ai.config import (
    CLAHE_CLIP_LIMIT,
    CLAHE_TILE_GRID,
    SHARPEN_STRENGTH,
    SHARPEN_STRENGTH_MILD,
    SHARPEN_STRENGTH_SEVERE,
    MIN_IMAGE_DIMENSION,
    MIN_SHORT_EDGE,
    MAX_UPSCALE_FACTOR,
)
from app.ai.preprocessing.quality import QualityReport, check_quality

logger = logging.getLogger(__name__)


def smart_enlarge_image(
    image: np.ndarray,
    target_dim: int = MIN_IMAGE_DIMENSION,
    target_short: int = MIN_SHORT_EDGE,
    max_factor: float = MAX_UPSCALE_FACTOR,
) -> Tuple[np.ndarray, float]:
    """
    Intelligently enlarges an image if its dimensions or text are too small for OCR.
    Uses high-fidelity Lanczos-4 interpolation followed by a subtle edge-crisping
    pass to counteract interpolation softness.

    Args:
        image: BGR numpy array.
        target_dim: Desired longest edge in pixels.
        target_short: Desired shortest edge in pixels.
        max_factor: Maximum enlargement factor.

    Returns:
        (enlarged_image, upscale_ratio) where upscale_ratio = new_dim / old_dim.
    """
    h, w = image.shape[:2]
    longest = max(h, w)
    shortest = min(h, w)

    scale_longest = target_dim / max(1, longest)
    scale_shortest = target_short / max(1, shortest)
    required_scale = max(scale_longest, scale_shortest)

    if required_scale <= 1.05:
        return image, 1.0

    scale = min(max_factor, required_scale)
    new_w = int(round(w * scale))
    new_h = int(round(h * scale))

    # Lanczos-4 interpolation gives sharpest text edge reconstruction
    enlarged = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)

    # Edge crisping to restore high frequencies after interpolation
    blur_pass = cv2.GaussianBlur(enlarged, (0, 0), sigmaX=1.0)
    crisp = cv2.addWeighted(enlarged, 1.35, blur_pass, -0.35, 0)

    actual_ratio = new_w / w
    logger.info(
        "Smart-enlarged small image from %dx%d to %dx%d (factor=%.2fx)",
        w, h, new_w, new_h, actual_ratio,
    )
    return crisp, actual_ratio


def adaptive_deblur_and_sharpen(
    image: np.ndarray,
    report: Optional[QualityReport] = None,
    blur_score: Optional[float] = None,
) -> np.ndarray:
    """
    Multi-scale deblurring and unsharp sharpening.
    Differentiates between mildly blurry ("a little blurry") and severely blurry packaging.

    Args:
        image: BGR numpy array.
        report: Optional QualityReport from check_quality().
        blur_score: Optional blur score if report not provided.

    Returns:
        Deblurred and sharpened BGR numpy array.
    """
    if report is None:
        report = check_quality(image)

    score = blur_score if blur_score is not None else report.blur_score
    is_severe = report.is_severely_blurry or score < 120.0

    if is_severe:
        # Severe blur path: Controlled unsharp masking without ringing or noise amplification
        smoothed = cv2.bilateralFilter(image, d=5, sigmaColor=25, sigmaSpace=25)

        fine_blur = cv2.GaussianBlur(smoothed, (0, 0), sigmaX=1.2)
        coarse_blur = cv2.GaussianBlur(smoothed, (0, 0), sigmaX=2.8)

        fine_diff = cv2.subtract(smoothed, fine_blur)
        coarse_diff = cv2.subtract(smoothed, coarse_blur)

        # Gentle blend preserving smooth background gradients
        enhanced_float = (
            smoothed.astype(np.float32)
            + 1.15 * fine_diff.astype(np.float32)
            + 0.35 * coarse_diff.astype(np.float32)
        )
        result = np.clip(enhanced_float, 0, 255).astype(np.uint8)

    else:
        # Mild blur path: "A little blurry"
        # Dual-band unsharp mask tuned to preserve smooth backgrounds without ringing
        fine_blur = cv2.GaussianBlur(image, (0, 0), sigmaX=1.0)
        coarse_blur = cv2.GaussianBlur(image, (0, 0), sigmaX=2.5)

        fine_diff = cv2.subtract(image, fine_blur)
        coarse_diff = cv2.subtract(image, coarse_blur)

        enhanced_float = (
            image.astype(np.float32)
            + SHARPEN_STRENGTH_MILD * fine_diff.astype(np.float32)
            + (SHARPEN_STRENGTH_MILD * 0.35) * coarse_diff.astype(np.float32)
        )
        result = np.clip(enhanced_float, 0, 255).astype(np.uint8)

    return result


def _apply_clahe(
    image: np.ndarray,
    clip_limit: float = CLAHE_CLIP_LIMIT,
    tile_grid: Tuple[int, int] = CLAHE_TILE_GRID,
) -> np.ndarray:
    """
    Apply CLAHE to L-channel of LAB space, leaving color channels untouched.
    Enhances faint ink, dot-matrix expiry codes, and low-contrast labels.
    """
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)

    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=tile_grid)
    l_eq = clahe.apply(l_ch)

    lab_eq = cv2.merge([l_eq, a_ch, b_ch])
    return cv2.cvtColor(lab_eq, cv2.COLOR_LAB2BGR)


def _apply_sharpen(image: np.ndarray) -> np.ndarray:
    """Legacy backward-compatible sharpen helper."""
    return adaptive_deblur_and_sharpen(image)


def enhance(image: np.ndarray, report: QualityReport) -> np.ndarray:
    """
    Apply conditional enhancements based on quality report.

    Args:
        image: BGR numpy array (original or resized).
        report: QualityReport from check_quality().

    Returns:
        Enhanced BGR numpy array.
    """
    result = image.copy()

    if report.needs_clahe:
        result = _apply_clahe(result)

    if report.needs_sharpening:
        result = adaptive_deblur_and_sharpen(result, report=report)

    return result


def enhance_image_for_ocr(image: np.ndarray) -> Tuple[np.ndarray, float, List[str]]:
    """
    Full master enhancement pipeline:
    1. Checks quality (sharpness, dimensions, contrast).
    2. Auto-enlarges small images / tiny text.
    3. Multi-scale deblurs if mildly or severely blurry.
    4. Applies CLAHE if contrast or brightness is poor.

    Args:
        image: BGR numpy array.

    Returns:
        (enhanced_image, original_to_enhanced_scale_factor, steps_applied)
        Note: scale_factor = original_dim / enhanced_dim.
        Multiply bounding box on enhanced image by scale_factor to get original coords.
    """
    steps: List[str] = []
    processed = image
    scale_factor = 1.0

    report = check_quality(processed)

    # 1. Enlarge if small
    if report.needs_enlargement:
        enlarged, ratio = smart_enlarge_image(
            processed,
            target_dim=MIN_IMAGE_DIMENSION,
            target_short=MIN_SHORT_EDGE,
            max_factor=MAX_UPSCALE_FACTOR,
        )
        if ratio > 1.05:
            processed = enlarged
            scale_factor = 1.0 / ratio
            steps.append(f"smart_enlarge({ratio:.2f}x)")
            # Re-evaluate quality on enlarged image
            report = check_quality(processed)

    # 2. Deblur / sharpen if a little blurry or severely blurry
    if report.needs_sharpening:
        processed = adaptive_deblur_and_sharpen(processed, report=report)
        tier = "severe_deblur" if report.is_severely_blurry else "mild_deblur_sharpen"
        steps.append(f"{tier}(blur_score={report.blur_score:.1f})")

    # 3. Contrast enhancement
    if report.needs_clahe or report.brightness_mean < 80:
        processed = _apply_clahe(processed)
        steps.append("clahe_contrast_boost")

    if not steps:
        steps.append("pristine_quality_maintained")

    logger.info("Image enhancement completed: %s", " → ".join(steps))
    return processed, scale_factor, steps

