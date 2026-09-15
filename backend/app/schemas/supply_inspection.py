from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class EvidenceRegionSchema(BaseModel):
    x: int = 0
    y: int = 0
    width: int = 0
    height: int = 0


class SupplyFindingSchema(BaseModel):
    type: str
    field: str
    severity: str = "medium"  # high, medium, low
    confidence: float = 0.0
    rule_reference: Optional[str] = None
    title: Optional[str] = None
    description: Optional[str] = None
    evidence_region: Optional[EvidenceRegionSchema] = None


class ScoreReasonSchema(BaseModel):
    factor: str
    points: int
    rule: Optional[str] = None
    detail: Optional[str] = None


class SupplyScoreBreakdownSchema(BaseModel):
    risk_score: int
    risk_level: str  # HIGH, MEDIUM, LOW, NEEDS_REVIEW
    reasons: List[ScoreReasonSchema] = Field(default_factory=list)


class SupplyInspectionCreate(BaseModel):
    supplier: Optional[str] = Field(None, description="Supplier or manufacturer company name")
    category: Optional[str] = Field("Packaged Food", description="Product commodity category")
    location: Optional[str] = Field(None, description="Consignment inspection location")
    inspector_id: Optional[int] = Field(101, description="Officer ID")
    inspector_name: Optional[str] = Field("Legal Metrology Officer", description="Inspector full name")
    notes: Optional[str] = Field(None, description="Consignment notes or premises details")


class SupplyInspectionResponse(BaseModel):
    supply_inspection_id: str
    total_images: int = 0
    status: str
    created_at: datetime


class SupplyInspectionStatusResponse(BaseModel):
    supply_id: str
    total: int
    processed: int
    failed: int
    analyzing: int = 0
    status: str
    current_stage: Optional[str] = None
    high_risk_count: int = 0
    medium_risk_count: int = 0
    low_risk_count: int = 0
    review_count: int = 0


class SupplyProductResponse(BaseModel):
    id: int
    product_id: str
    product_index: int
    image_url: str
    file_name: str
    product_name: Optional[str] = None
    status: str
    risk_score: Optional[int] = None
    risk_level: Optional[str] = None
    confidence: Optional[float] = None
    error_message: Optional[str] = None
    declarations: Optional[Dict[str, Any]] = None
    findings: List[SupplyFindingSchema] = Field(default_factory=list)
    score_breakdown: Optional[SupplyScoreBreakdownSchema] = None
    inspector_decision: Optional[str] = None
    inspector_note: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime
    image_quality: Optional[Dict[str, Any]] = None
    enhanced_image_url: Optional[str] = None
    florence_visual: Optional[Dict[str, Any]] = None
    evidence_verification: Optional[Dict[str, Any]] = None
    mrp_tampering: Optional[Dict[str, Any]] = None
    readability: Optional[Dict[str, Any]] = None
    priority_reasons: Optional[List[str]] = None


class SupplyInspectionDetailResponse(BaseModel):
    supply_id: str
    supplier: Optional[str] = None
    category: Optional[str] = None
    location: Optional[str] = None
    inspector_name: Optional[str] = None
    status: str
    current_stage: Optional[str] = None
    created_at: datetime
    total_products: int
    processed_products: int
    failed_products: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    review_count: int
    priority_level: str  # HIGH, MEDIUM, LOW
    recommended_action: str
    pattern_summary: Optional[Dict[str, Any]] = None
    products: List[SupplyProductResponse] = Field(default_factory=list)


class InspectorDecisionRequest(BaseModel):
    decision: str = Field(
        ...,
        description="One of: confirm_finding, needs_review, false_positive, mark_for_physical_inspection",
    )
    note: Optional[str] = None


class InspectorDecisionResponse(BaseModel):
    product_id: str
    inspector_decision: str
    reviewed_at: datetime
    status: str = "UPDATED"


class SupplyInspectionSummaryItem(BaseModel):
    supply_id: str
    supplier: Optional[str] = None
    category: Optional[str] = None
    location: Optional[str] = None
    status: str
    total_products: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    created_at: datetime
