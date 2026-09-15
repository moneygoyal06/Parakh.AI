from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict, Field


class FindingItem(BaseModel):
    field: str
    status: str = "POTENTIAL_ISSUE"  # POTENTIAL_ISSUE | PASS | NEEDS_REVIEW
    reason: Optional[str] = None
    confidence: Optional[float] = None
    severity: str = "MEDIUM"  # LOW | MEDIUM | HIGH | CRITICAL
    rule_reference: Optional[str] = None
    rule_id: Optional[str] = None
    title: Optional[str] = None
    detected: Optional[str] = None
    expected: Optional[str] = None
    recommendation: Optional[str] = None
    bounding_box: Optional[List[int]] = None
    crop_path: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RuleResultItem(BaseModel):
    id: str
    rule_id: Optional[str] = None
    title: str
    severity: str
    expected: str
    description: Optional[str] = None
    statutory_reference: Optional[str] = None
    detected: Optional[str] = None
    status: str  # PASS | FAIL
    reason: Optional[str] = None
    recommendation: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ComplianceAssessmentSummary(BaseModel):
    critical_failed: int = 0
    major_failed: int = 0
    passed: int = 0
    total_rules: int = 12

    model_config = ConfigDict(from_attributes=True)


class ViolationSummary(BaseModel):
    critical: List[str] = Field(default_factory=list)
    major: List[str] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)


class LegalMetrologyAssessment(BaseModel):
    status: str = "REJECTED"  # APPROVED | REJECTED
    approved: bool = False
    score: int = 0
    summary: ComplianceAssessmentSummary = Field(default_factory=ComplianceAssessmentSummary)
    rules: List[RuleResultItem] = Field(default_factory=list)
    violations: ViolationSummary = Field(default_factory=ViolationSummary)

    model_config = ConfigDict(from_attributes=True)


class ComplianceAnalysisOutput(BaseModel):
    findings: List[FindingItem] = Field(default_factory=list)
    assessment: Optional[LegalMetrologyAssessment] = None

    model_config = ConfigDict(from_attributes=True)
