"""PARAKH AI: Member 4 Evidence Adapter.

Bridges backend image paths and bounding boxes into Member 4's OpenCV
evidence generator, creating both highlighted annotations and plain context crops.
"""
from __future__ import annotations

import logging
from pathlib import Path
from typing import List, Tuple, Union
import cv2

logger = logging.getLogger("parakh.evidence.adapter")


class Member4EvidenceAdapter:
    """Adapter for Member 4 OpenCV Evidence Generation."""

    @staticmethod
    def clamp_and_convert_bbox(
        bbox: List[int],
        width: int,
        height: int,
        is_xywh: bool = True,
    ) -> Tuple[int, int, int, int]:
        """
        Converts and clamps bounding box to [x1, y1, x2, y2] within image dimensions.
        If is_xywh is True, converts [x, y, width, height] -> [x1, y1, x2, y2].
        """
        if len(bbox) != 4:
            raise ValueError(f"Bounding box must contain 4 coordinates, got {len(bbox)}: {bbox}")

        if is_xywh:
            x, y, w, h = [int(v) for v in bbox]
            x1, y1 = x, y
            x2, y2 = x + max(1, w), y + max(1, h)
        else:
            x1, y1, x2, y2 = [int(v) for v in bbox]

        x1 = max(0, min(x1, width - 1))
        y1 = max(0, min(y1, height - 1))
        x2 = max(x1 + 1, min(x2, width))
        y2 = max(y1 + 1, min(y2, height))

        return x1, y1, x2, y2

    @classmethod
    def enhance_crop(cls, crop: cv2.Mat) -> cv2.Mat:
        """
        Safely returns the crop without distorting colors or contrast.
        If the image is already clear, preserves original pixels directly.
        """
        if crop is None or crop.size == 0:
            return crop
        return crop

    @classmethod
    def enhance_file_in_place(cls, file_path: Union[str, Path]) -> bool:
        """
        Safe no-op to prevent destructive iterative re-filtering of crop files.
        """
        return True

    @classmethod
    def generate_evidence(
        cls,
        image_path: str,
        bbox: List[int],
        output_dir: Union[str, Path],
        finding_id: str,
        is_xywh: bool = True,
        enhanced_source_path: Optional[str] = None,
    ) -> Tuple[str, str]:
        """
        Generates context crop and highlighted annotation directly from the original photo.
        If the original region is already clear, preserves the original photo faithfully without distortion.
        If the image is already enhanced or clear, does not apply distorting filters.

        Returns:
            Tuple[str, str]: (crop_path, highlighted_path)
        """
        # Always use original photo for genuine pixel fidelity and coordinate matching
        path_obj = Path(image_path)
        if not path_obj.is_file() and enhanced_source_path:
            path_obj = Path(enhanced_source_path)
        if not path_obj.is_file():
            raise FileNotFoundError(f"Source image file not found: {image_path}")

        image = cv2.imread(str(path_obj))
        if image is None:
            raise ValueError(f"Could not decode image at: {path_obj}")

        height, width = image.shape[:2]
        x1, y1, x2, y2 = cls.clamp_and_convert_bbox(bbox, width, height, is_xywh=is_xywh)

        box_w = max(1, x2 - x1)
        box_h = max(1, y2 - y1)

        # Context padding around the detected text box so it can be read in full package context
        desired_w = max(box_w + 80, 260)
        desired_h = max(box_h + 50, 130)

        pad_x = max(24, (desired_w - box_w) // 2)
        pad_y = max(18, (desired_h - box_h) // 2)

        cx1 = max(0, x1 - pad_x)
        cy1 = max(0, y1 - pad_y)
        cx2 = min(width, x2 + pad_x)
        cy2 = min(height, y2 + pad_y)

        # Clean crop directly from original photo — strictly preserving genuine pixels and colors
        clean_crop = image[cy1:cy2, cx1:cx2].copy()

        # Coordinates of detected declaration box within the crop
        rx1 = max(0, x1 - cx1)
        ry1 = max(0, y1 - cy1)
        rx2 = min(clean_crop.shape[1] - 1, x2 - cx1)
        ry2 = min(clean_crop.shape[0] - 1, y2 - cy1)

        ch, cw = clean_crop.shape[:2]

        # If image is already clear and has sufficient display resolution, paste original photo directly
        is_already_clear = (cw >= 220 and ch >= 90)

        if is_already_clear:
            # Paste original photo directly without distortion, filtering, or color altering
            display_crop = clean_crop.copy()
            drx1, dry1, drx2, dry2 = rx1, ry1, rx2, ry2
        else:
            # If crop is too compact, upscale smoothly with Lanczos-4
            # strictly preserving original colors (NO CLAHE, NO unsharp mask color distortion)
            scale = min(2.5, max(1.4, 300.0 / max(1, cw), 140.0 / max(1, ch)))
            display_crop = cv2.resize(
                clean_crop,
                (int(round(cw * scale)), int(round(ch * scale))),
                interpolation=cv2.INTER_LANCZOS4,
            )
            scale_x = display_crop.shape[1] / max(1, cw)
            scale_y = display_crop.shape[0] / max(1, ch)
            drx1 = int(round(rx1 * scale_x))
            dry1 = int(round(ry1 * scale_y))
            drx2 = int(round(rx2 * scale_x))
            dry2 = int(round(ry2 * scale_y))

        # Highlighted crop with crisp statutory red outline on genuine photo pixels
        highlighted_crop = display_crop.copy()
        if drx2 > drx1 + 4 and dry2 > dry1 + 4:
            cv2.rectangle(
                highlighted_crop,
                (drx1, dry1),
                (drx2, dry2),
                (0, 0, 220),  # Crisp statutory red in BGR
                2,
                lineType=cv2.LINE_AA,
            )

        # Output paths
        out = Path(output_dir)
        out.mkdir(parents=True, exist_ok=True)
        crop_path = out / f"{finding_id}_crop.jpg"
        highlighted_path = out / f"{finding_id}_highlighted.jpg"

        cv2.imwrite(str(crop_path), display_crop, [cv2.IMWRITE_JPEG_QUALITY, 98])
        cv2.imwrite(str(highlighted_path), highlighted_crop, [cv2.IMWRITE_JPEG_QUALITY, 98])

        logger.info(
            "Visual evidence generated for %s: crop=%s, highlighted=%s",
            finding_id,
            crop_path.name,
            highlighted_path.name,
        )

        return str(crop_path.as_posix()), str(highlighted_path.as_posix())
