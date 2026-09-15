"""
app/ai/preprocessing/enhancement_pipeline.py — Real-ESRGAN / Super-Resolution Pipeline.

Respects:
  • Quality-gated activation: Enhancement runs ONLY if image quality recommends it.
  • Never runs blindly on already sharp, high-resolution images.
  • External service modularity: Uses ESRGAN_API_URL if configured.
  • High-fidelity fallback: High-order Lanczos-4 super-resolution with edge restoration
    and LAB CLAHE contrast recovery if external service is offline.
  • Integrity: Enhanced images are strictly auxiliary readability aids;
    the original image is always retained and presented side-by-side.
"""
from __future__ import annotations

import logging
import os
import uuid
from pathlib import Path
from typing import Dict, Optional, Tuple, Any
import cv2
import numpy as np
from PIL import Image

from app.core.config import settings
from app.ai.preprocessing.quality_analyzer import ImageQualityAnalyzer, QualityAnalysisResult

logger = logging.getLogger("parakh.ai.enhancement")

# Environment variable for external Real-ESRGAN server
ESRGAN_API_URL = os.getenv("ESRGAN_API_URL", "")


class ImageEnhancementPipeline:
    """Manages conditional Real-ESRGAN and image enhancement."""

    @classmethod
    def process(
        cls,
        image_path: str,
        force: bool = False,
        quality_result: Optional[QualityAnalysisResult] = None,
    ) -> Dict[str, Any]:
        """
        Conditionally enhances an image based on quality metrics.

        Returns:
            {
                "original_path": str,
                "enhanced_path": str,
                "was_enhanced": bool,
                "enhancement_status": str,  # "ENHANCED" | "NOT_REQUIRED" | "SKIPPED"
                "quality": QualityAnalysisResult.to_dict(),
                "label": str,
            }
        """
        p = Path(image_path)
        if not p.exists():
            raise FileNotFoundError(f"Image not found: {image_path}")

        orig_bgr = cv2.imread(str(p))
        if orig_bgr is None:
            raise ValueError(f"Could not load image: {image_path}")

        # 1. Image Quality Assessment
        if quality_result is None:
            quality_result = ImageQualityAnalyzer.analyze(orig_bgr)

        # Guard: If image is already enhanced or has enhanced in name/path, do not enhance again
        p_lower = str(p.as_posix()).lower()
        if p.name.startswith("enhanced_") or "enhanced" in p.parts or "enhanced" in p_lower:
            logger.info("Image %s is already enhanced. Not enhancing again.", p.name)
            return {
                "original_path": str(p.as_posix()),
                "enhanced_path": str(p.as_posix()),
                "was_enhanced": True,
                "enhancement_status": "ALREADY_ENHANCED",
                "quality": quality_result.to_dict(),
                "label": "Enhanced Image (Preserved)",
            }

        # Guard: If image is already clear and of sufficient quality, do not enhance
        if not force and (
            not quality_result.enhancement_recommended
            or quality_result.score >= 70
            or quality_result.breakdown.sharpness >= 65
        ):
            logger.info(
                "Image %s quality score is %d/100 (sufficient quality / already clear). Using original photo directly.",
                p.name,
                quality_result.score,
            )
            return {
                "original_path": str(p.as_posix()),
                "enhanced_path": str(p.as_posix()),
                "was_enhanced": False,
                "enhancement_status": "NOT_REQUIRED",
                "quality": quality_result.to_dict(),
                "label": "Original Image (Already Clear)",
            }

        # 3. Target storage directory for enhanced images
        enhanced_dir = settings.storage_dir / "images" / "enhanced"
        enhanced_dir.mkdir(parents=True, exist_ok=True)
        enhanced_filename = f"enhanced_{p.stem}_{uuid.uuid4().hex[:6]}.jpg"
        target_enhanced_path = enhanced_dir / enhanced_filename

        logger.info(
            "Enhancement recommended for %s (score %d/100). Executing Real-ESRGAN / Super-Res pipeline...",
            p.name,
            quality_result.score,
        )

        # 4. Attempt external Real-ESRGAN API if configured
        enhanced_bgr = None
        if ESRGAN_API_URL:
            enhanced_bgr = cls._call_esrgan_api(str(p))

        # 5. High-fidelity built-in super-resolution & unsharp deblurring fallback
        if enhanced_bgr is None:
            enhanced_bgr = cls._apply_super_resolution_and_deblur(orig_bgr, quality_result)

        # 6. Save enhanced image
        cv2.imwrite(str(target_enhanced_path), enhanced_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 96])

        return {
            "original_path": str(p.as_posix()),
            "enhanced_path": str(target_enhanced_path.as_posix()),
            "was_enhanced": True,
            "enhancement_status": "ENHANCED",
            "quality": quality_result.to_dict(),
            "label": "AI Enhanced — for readability assistance",
        }

    @classmethod
    def _call_esrgan_api(cls, image_path: str) -> Optional[np.ndarray]:
        """Calls external Real-ESRGAN service if active."""
        try:
            import httpx
            with open(image_path, "rb") as f:
                files = {"file": (Path(image_path).name, f, "image/jpeg")}
                resp = httpx.post(ESRGAN_API_URL, files=files, timeout=12.0)
                if resp.status_code == 200:
                    arr = np.frombuffer(resp.content, np.uint8)
                    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                    if img is not None:
                        logger.info("Successfully enhanced image via external Real-ESRGAN service.")
                        return img
        except Exception as e:
            logger.warning("External Real-ESRGAN API call failed (%s). Falling back to built-in super-res.", e)
        return None

    @classmethod
    def _apply_super_resolution_and_deblur(
        cls,
        image: np.ndarray,
        quality: QualityAnalysisResult,
    ) -> np.ndarray:
        """
        Built-in high-fidelity super-resolution and unsharp restoration.
        Preserves text geometry and prevents character halation.
        """
        h, w = image.shape[:2]
        min_dim = min(h, w)

        # Determine scale factor based on resolution
        scale = 1.0
        if min_dim < 600:
            scale = 2.0
        elif min_dim < 1000:
            scale = 1.5

        if scale > 1.05:
            new_w = int(round(w * scale))
            new_h = int(round(h * scale))
            upscaled = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_LANCZOS4)
        else:
            upscaled = image.copy()

        # Multi-scale unsharp masking for text clarity without halos
        blur = cv2.GaussianBlur(upscaled, (0, 0), sigmaX=1.0)
        sharpened = cv2.addWeighted(upscaled, 1.20, blur, -0.20, 0)

        # LAB CLAHE local contrast enhancement ONLY if contrast is actually low
        lab = cv2.cvtColor(sharpened, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        if float(np.std(l)) < 38.0:
            clahe = cv2.createCLAHE(clipLimit=1.2, tileGridSize=(8, 8))
            l = clahe.apply(l)
        lab_enhanced = cv2.merge((l, a, b))
        enhanced = cv2.cvtColor(lab_enhanced, cv2.COLOR_LAB2BGR)

        return enhanced
