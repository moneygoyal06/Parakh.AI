from typing import Optional, List
from pydantic import BaseModel, ConfigDict


class EvidenceItem(BaseModel):
    finding_id: str
    image_id: Optional[str] = None
    bbox: List[int] = []  # [x, y, width, height]
    crop_path: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class EvidenceResponse(BaseModel):
    id: int
    finding_id: str
    image_id: Optional[str] = None
    bbox: List[int] = []
    crop_path: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
