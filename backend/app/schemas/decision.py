from typing import Optional
from pydantic import BaseModel, ConfigDict


class InspectorVerificationRequest(BaseModel):
    inspector_id: int
    decision: str  # VERIFIED | REJECTED | FALSE_POSITIVE | NEEDS_FURTHER_REVIEW
    note: Optional[str] = None


class InspectorVerificationResponse(BaseModel):
    finding_id: str
    decision: str
    inspector_id: int
    status: str = "UPDATED"

    model_config = ConfigDict(from_attributes=True)
