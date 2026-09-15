"""
utils/image_io.py — Image loading, resizing, and coordinate remapping helpers.
"""
from pathlib import Path
from typing import Tuple, List

import cv2
import numpy as np

from app.ai.config import (
    MAX_IMAGE_DIMENSION,
    MIN_IMAGE_DIMENSION,
    MIN_SHORT_EDGE,
    MAX_UPSCALE_FACTOR,
)


def load_image(source) -> np.ndarray:
    """
    Load an image from a file path (str/Path) or raw bytes.
    Returns a BGR numpy array as read by OpenCV.
    """
    if isinstance(source, (str, Path)):
        img = cv2.imread(str(source))
        if img is None:
            raise ValueError(f"Could not read image from path: {source}")
        return img

    if isinstance(source, (bytes, bytearray)):
        arr = np.frombuffer(source, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("Could not decode image from bytes.")
        return img

    raise TypeError(f"Unsupported image source type: {type(source)}")


def resize_for_ocr(image: np.ndarray) -> Tuple[np.ndarray, float]:
    """
    Resizes image for optimal OCR extraction:
    - Downscales if longest dimension > MAX_IMAGE_DIMENSION.
    - Intelligently upscales if image is too small (< MIN_IMAGE_DIMENSION or < MIN_SHORT_EDGE).
    - Preserves aspect ratio with edge-crisping interpolation.
    
    Returns (resized_image, scale_factor) where scale_factor = original_dim / resized_dim.
    Multiply coordinates on resized_image by scale_factor to get original-image coords.
    """
    h, w = image.shape[:2]
    longest = max(h, w)
    shortest = min(h, w)

    # 1. Downscale if excessively large
    if longest > MAX_IMAGE_DIMENSION:
        scale = MAX_IMAGE_DIMENSION / longest
        new_w = int(round(w * scale))
        new_h = int(round(h * scale))
        resized = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)
        return resized, 1.0 / scale

    # 2. Upscale if too small for clear character recognition
    scale_longest = MIN_IMAGE_DIMENSION / max(1, longest)
    scale_shortest = MIN_SHORT_EDGE / max(1, shortest)
    required_scale = max(scale_longest, scale_shortest)

    if required_scale > 1.08:
        scale = min(MAX_UPSCALE_FACTOR, required_scale)
        new_w = int(round(w * scale))
        new_h = int(round(h * scale))
        # Lanczos-4 produces the sharpest text strokes when upscaling
        resized = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)
        # Restore high frequencies after interpolation
        blur_pass = cv2.GaussianBlur(resized, (0, 0), sigmaX=1.0)
        crisp = cv2.addWeighted(resized, 1.35, blur_pass, -0.35, 0)
        return crisp, 1.0 / scale

    return image, 1.0


def remap_bbox_to_original(
    bbox: List[float], scale_factor: float
) -> List[int]:
    """
    Convert a bounding box in resized-image coordinates back to original-image coordinates.

    Args:
        bbox:         [x1, y1, x2, y2] in resized space.
        scale_factor: Value returned by resize_for_ocr (original / resized).

    Returns:
        [x1, y1, x2, y2] rounded to integers in original image space.
    """
    return [int(round(v * scale_factor)) for v in bbox]


def poly_to_rect(poly: List[List[float]]) -> List[float]:
    """
    Convert PaddleOCR's 4-point polygon [[x1,y1],[x2,y2],[x3,y3],[x4,y4]]
    to an axis-aligned bounding rectangle [x_min, y_min, x_max, y_max].
    """
    xs = [pt[0] for pt in poly]
    ys = [pt[1] for pt in poly]
    return [min(xs), min(ys), max(xs), max(ys)]
