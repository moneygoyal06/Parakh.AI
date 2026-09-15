from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class ImageUploadResponse(BaseModel):
    image_id: str
    inspection_id: str
    image_type: str
    file_name: str
    status: str = "UPLOADED"

    model_config = ConfigDict(from_attributes=True)


class ImageDetailResponse(BaseModel):
    image_id: str
    inspection_id: str
    file_name: str
    file_path: Optional[str] = None
    image_url: Optional[str] = None
    image_type: str
    width: int
    height: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
