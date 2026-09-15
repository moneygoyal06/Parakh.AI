"""
app/ai/smart_cropper.py — Smart Targeted Region Cropper for PARAKH AI.

Generates targeted crops for statutory declarations:
  • MRP (Crop A)
  • Net Quantity (Crop B)
  • Manufacturer / Packer (Crop C)
  • Date / Batch (Crop D)
  • Consumer Care (Crop E)
  • Product Name (Crop F)

Ensures safe margins, clamps coordinates within image boundaries,
and saves crops for inspection evidence lens and targeted OCR reading.
"""
from __future__ import annotations

import logging
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import cv2
import numpy as np

from app.core.config import settings

logger = logging.getLogger("parakh.ai.cropper")


class SmartRegionCropper:
    """Extracts and saves targeted crops based on Florence-2 / OCR detected coordinates."""

    @classmethod
    def crop_regions(
        cls,
        image_path: str,
        regions: Dict[str, Any],
        context_id: str = "generic",
        padding_pct: float = 0.10,
    ) -> Dict[str, Dict[str, Any]]:
        """
        Extracts crops for each declared region and persists them to disk.

        Args:
            image_path: Path to source or enhanced image.
            regions: Dict mapping field names to bboxes:
                     either [x, y, width, height] or VisualRegion or dict with bbox.
            context_id: Inspection ID or Consignment ID for organized folder storage.
            padding_pct: Extra boundary context padding around crop (default 10%).

        Returns:
            Dict mapping field_key to:
            {
                "field": str,
                "crop_path": str,
                "crop_url": str,
                "bbox": [x, y, w, h],
                "width": int,
                "height": int,
            }
        """
        p = Path(image_path)
        if not p.exists():
            return {}

        img = cv2.imread(str(p))
        if img is None:
            return {}

        img_h, img_w = img.shape[:2]

        # Directory for crop storage
        crops_dir = settings.storage_dir / "crops" / context_id
        crops_dir.mkdir(parents=True, exist_ok=True)

        results: Dict[str, Dict[str, Any]] = {}

        for field_key, reg_info in regions.items():
            if not reg_info:
                continue

            # Extract raw bbox
            bbox = None
            if isinstance(reg_info, (list, tuple)) and len(reg_info) == 4:
                bbox = [int(v) for v in reg_info]
            elif hasattr(reg_info, "bbox"):
                bbox = [int(v) for v in reg_info.bbox]
            elif isinstance(reg_info, dict) and "bbox" in reg_info:
                bbox = [int(v) for v in reg_info["bbox"]]

            if not bbox or len(bbox) != 4:
                continue

            rx, ry, rw, rh = bbox

            # Handle 0 or negative dimensions gracefully
            if rw <= 0 or rh <= 0:
                continue

            # Add padding margin
            pad_x = int(rw * padding_pct)
            pad_y = int(rh * padding_pct)

            x1 = max(0, rx - pad_x)
            y1 = max(0, ry - pad_y)
            x2 = min(img_w, rx + rw + pad_x)
            y2 = min(img_h, ry + rh + pad_y)

            crop_h = y2 - y1
            crop_w = x2 - x1
            if crop_w < 10 or crop_h < 10:
                continue

            crop_img = img[y1:y2, x1:x2]

            # Save crop to disk
            crop_filename = f"crop_{field_key}_{uuid.uuid4().hex[:6]}.jpg"
            crop_target = crops_dir / crop_filename
            cv2.imwrite(str(crop_target), crop_img, [int(cv2.IMWRITE_JPEG_QUALITY), 95])

            # Relative URL for static serving
            crop_rel = f"storage/crops/{context_id}/{crop_filename}"

            results[field_key] = {
                "field": field_key,
                "crop_path": str(crop_target.resolve()),
                "crop_url": crop_rel,
                "bbox": [x1, y1, crop_w, crop_h],
                "width": crop_w,
                "height": crop_h,
            }

        return results
