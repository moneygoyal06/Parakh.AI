from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import require_inspector
from app.models.user import User
from app.schemas.image import ImageUploadResponse
from app.services.image_service import ImageService

router = APIRouter(tags=["Images"])


@router.post(
    "/inspection/{inspection_id}/images",
    response_model=ImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload Inspection Image",
)
async def upload_inspection_image(
    inspection_id: str,
    image: UploadFile = File(...),
    image_type: str = Form("OTHER"),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """
    Upload an image for a specific inspection.
    Validates file type (JPG/PNG/WebP), Pillow readability, non-zero dimensions,
    and saves to storage/images/.
    """
    return await ImageService.upload_image(
        db=db,
        inspection_id_str=inspection_id,
        file=image,
        image_type=image_type,
    )


@router.post(
    "/inspection/{inspection_id}/images/batch",
    response_model=List[ImageUploadResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload Multiple Inspection Images (Multi-Angle)",
)
async def upload_inspection_images_batch(
    inspection_id: str,
    images: List[UploadFile] = File(...),
    image_types: Optional[List[str]] = Form(None),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """
    Upload multiple images across various angles for a specific inspection in one call.
    """
    return await ImageService.upload_batch(
        db=db,
        inspection_id_str=inspection_id,
        files=images,
        image_types=image_types,
    )

