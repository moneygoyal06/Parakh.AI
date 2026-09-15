from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict


class InspectionCreate(BaseModel):
    inspector_id: Optional[int] = None
    inspection_type: str = "ROUTINE"
    location: Optional[str] = None
    category: Optional[str] = None


class InspectionResponse(BaseModel):
    inspection_id: str
    status: str

    model_config = ConfigDict(from_attributes=True)


class InspectionSummaryResponse(BaseModel):
    inspection_id: str
    status: str
    inspector_id: Optional[int] = None
    inspection_type: Optional[str] = "ROUTINE"
    location: Optional[str] = None
    category: Optional[str] = None
    created_at: Optional[datetime] = None
    product_name: Optional[str] = None
    findings_count: int = 0
    risk_score: Optional[int] = None
    risk_level: Optional[str] = None
    review_status: str = "PENDING"

    model_config = ConfigDict(from_attributes=True)


class DashboardStatsResponse(BaseModel):
    today_inspections: int
    pending_review: int
    high_risk: int
    completed: int
    total_inspections: int

    model_config = ConfigDict(from_attributes=True)