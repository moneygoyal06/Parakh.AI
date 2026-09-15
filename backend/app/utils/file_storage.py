import io
import os
import uuid
from pathlib import Path
from typing import Tuple
from PIL import Image

from app.core.config import settings

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}


def sanitize_filename(filename: str) -> str:
    """Strip dangerous path characters and prevent path traversal."""
    base = os.path.basename(filename)
    clean = "".join(c for c in base if c.isalnum() or c in (".", "_", "-")).strip()
    return clean or "upload"


def validate_image_file(content: bytes, content_type: str | None = None, filename: str | None = None) -> Tuple[int, int, str]:
    """
    Validates uploaded image content:
    - Checks file extension
    - Checks MIME type
    - Verifies image readability via Pillow
    - Verifies non-zero dimensions
    Returns (width, height, normalized_extension).
    """
    if not content or len(content) == 0:
        raise ValueError("Uploaded file is empty.")

    # Validate extension if filename provided
    ext = ".jpg"
    if filename:
        raw_ext = Path(filename).suffix.lower()
        if raw_ext not in ALLOWED_IMAGE_EXTENSIONS:
            raise ValueError(f"Unsupported file extension '{raw_ext}'. Allowed: {', '.join(sorted(ALLOWED_IMAGE_EXTENSIONS))}")
        ext = raw_ext
    elif content_type:
        if "png" in content_type:
            ext = ".png"
        elif "webp" in content_type:
            ext = ".webp"
        else:
            ext = ".jpg"

    # Validate MIME type if provided
    if content_type and content_type not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported MIME type '{content_type}'. Allowed: {', '.join(sorted(ALLOWED_MIME_TYPES))}")

    # Validate actual image readability and non-zero dimensions
    try:
        with Image.open(io.BytesIO(content)) as img:
            img.verify()
    except Exception as e:
        raise ValueError(f"Invalid or corrupted image file: {str(e)}")

    # Re-open for dimension inspection (verify() invalidates file pointer in PIL)
    try:
        with Image.open(io.BytesIO(content)) as img:
            width, height = img.size
            if width <= 0 or height <= 0:
                raise ValueError("Image dimensions must be greater than zero.")
            return width, height, ext
    except Exception as e:
        raise ValueError(f"Failed to inspect image dimensions: {str(e)}")


def enhance_image_content(content: bytes, ext: str) -> Tuple[bytes, int, int, list[str]]:
    """
    Inspects image bytes for blurriness and small dimensions.
    If the image is blurry ("a little blurry" or severe) or small,
    it automatically enlarges and sharpens the image to optimal OCR quality.
    Returns (processed_bytes, width, height, steps_applied).
    """
    try:
        import cv2
        import numpy as np
        from app.ai.preprocessing.enhancement import enhance_image_for_ocr
        from app.ai.preprocessing.quality import check_quality

        arr = np.frombuffer(content, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            with Image.open(io.BytesIO(content)) as pil_img:
                return content, pil_img.width, pil_img.height, []

        orig_h, orig_w = img.shape[:2]
        quality = check_quality(img)

        if quality.needs_enlargement or quality.needs_sharpening or quality.needs_clahe:
            enhanced, scale_factor, steps = enhance_image_for_ocr(img)
            new_h, new_w = enhanced.shape[:2]

            target_ext = ext if ext.lower() in (".jpg", ".jpeg", ".png", ".webp") else ".jpg"
            if target_ext in (".jpg", ".jpeg"):
                encode_params = [int(cv2.IMWRITE_JPEG_QUALITY), 95]
            elif target_ext == ".png":
                encode_params = [int(cv2.IMWRITE_PNG_COMPRESSION), 4]
            else:
                encode_params = [int(cv2.IMWRITE_WEBP_QUALITY), 95]

            success, enc_bytes = cv2.imencode(target_ext, enhanced, encode_params)
            if success:
                return enc_bytes.tobytes(), new_w, new_h, steps

        return content, orig_w, orig_h, []
    except Exception:
        # Resilient fallback: return original content safely
        return content, 0, 0, []


def save_image_file(content: bytes, ext: str) -> Tuple[str, str]:
    """
    Saves image bytes into storage/images/ using a collision-resistant unique name.
    Returns (file_name, file_path).
    """
    unique_name = f"{uuid.uuid4().hex[:16]}{ext}"
    dest = settings.images_dir / unique_name
    dest.write_bytes(content)
    return unique_name, str(dest.as_posix())


def save_crop_region(image_path: str, bbox: list[int], crop_prefix: str = "crop") -> str | None:
    """
    Crops the given bounding box [x, y, width, height] from image_path
    and saves to storage/crops/. Returns crop_path or None if failure.
    """
    try:
        p = Path(image_path)
        if not p.exists() or len(bbox) != 4:
            return None

        x, y, w, h = bbox
        if w <= 0 or h <= 0:
            return None

        with Image.open(p) as img:
            # PIL crop expects (left, upper, right, lower)
            crop_box = (max(0, x), max(0, y), min(img.width, x + w), min(img.height, y + h))
            cropped = img.crop(crop_box)
            crop_filename = f"{crop_prefix}_{uuid.uuid4().hex[:12]}.jpg"
            dest = settings.crops_dir / crop_filename
            cropped.convert("RGB").save(dest, "JPEG")
            return str(dest.as_posix())
    except Exception:
        return None
