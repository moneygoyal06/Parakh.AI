from pathlib import Path
from typing import List, Optional
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session

from app.models.inspection import Inspection
from app.models.image import Image
from app.schemas.image import ImageUploadResponse
from app.utils.ids import generate_id
from app.utils.file_storage import (
    validate_image_file,
    save_image_file,
    sanitize_filename,
)


class ImageService:
    @staticmethod
    async def upload_image(
        db: Session,
        inspection_id_str: str,
        file: UploadFile,
        image_type: str = "OTHER",
    ) -> ImageUploadResponse:
        """
        Validates and uploads an image for an inspection:
        - Ensures inspection exists
        - Sanitizes filename
        - Validates extension, MIME type, PIL readability, non-zero dimensions
        - Saves to storage/images/
        - Stores metadata in database
        """
        # 1. Verify inspection exists
        inspection = db.query(Inspection).filter(Inspection.inspection_id == inspection_id_str).first()
        if not inspection:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"INSPECTION_NOT_FOUND: Inspection with ID '{inspection_id_str}' does not exist.",
            )

        # 2. Normalize and validate image_type
        valid_types = {"FRONT", "BACK", "SIDE", "TOP", "OTHER"}
        norm_type = image_type.upper().strip()
        if norm_type not in valid_types:
            norm_type = "OTHER"

        # 3. Read content and validate
        try:
            content = await file.read()
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"INVALID_IMAGE: Failed to read uploaded file: {str(e)}",
            )

        clean_orig_name = sanitize_filename(file.filename or "image.jpg")
        try:
            width, height, ext = validate_image_file(
                content=content,
                content_type=file.content_type,
                filename=clean_orig_name,
            )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"INVALID_IMAGE: {str(e)}",
            )

        # 4. Save file to storage
        try:
            unique_name, file_path = save_image_file(content, ext)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"INTERNAL_SERVER_ERROR: Failed to save image to disk: {str(e)}",
            )

        # 5. Persist image metadata
        image_id = generate_id("IMG")
        image_record = Image(
            image_id=image_id,
            inspection_id=inspection.id,
            file_name=unique_name,
            file_path=file_path,
            image_type=norm_type,
            width=width,
            height=height,
        )
        db.add(image_record)

        # Update inspection status if currently CREATED
        if inspection.status == "CREATED":
            inspection.status = "IMAGE_UPLOADED"

        db.commit()
        db.refresh(image_record)

        return ImageUploadResponse(
            image_id=image_record.image_id,
            inspection_id=inspection.inspection_id,
            image_type=image_record.image_type,
            file_name=image_record.file_name,
            status="UPLOADED",
        )

    @staticmethod
    async def upload_batch(
        db: Session,
        inspection_id_str: str,
        files: List[UploadFile],
        image_types: Optional[List[str]] = None,
    ) -> List[ImageUploadResponse]:
        """Uploads multiple package angle photos in one call."""
        results: List[ImageUploadResponse] = []
        for idx, f in enumerate(files):
            i_type = "OTHER"
            if image_types and idx < len(image_types):
                i_type = image_types[idx]
            res = await ImageService.upload_image(db, inspection_id_str, f, image_type=i_type)
            results.append(res)
        return results
