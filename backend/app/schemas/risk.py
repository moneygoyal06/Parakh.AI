from typing import Optional
from pydantic import BaseModel, ConfigDict


class RiskAssessment(BaseModel):
    score: int  # 0 to 100
    level: str  # Low | Moderate | High | Critical
    risk_score: Optional[int] = None
    risk_level: Optional[str] = None
    critical_findings: int = 0
    major_findings: int = 0
    minor_findings: int = 0
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
