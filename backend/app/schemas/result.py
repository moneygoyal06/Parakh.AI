from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict
from .ocr import DeclarationField
from .evidence import EvidenceResponse
from .image import ImageDetailResponse


class ProductSchema(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    pack_size: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class FindingDecisionResponse(BaseModel):
    inspector_id: int
    decision: str
    note: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class FindingResponse(BaseModel):
    id: int
    finding_id: str
    field: str
    status: str
    reason: Optional[str] = None
    confidence: Optional[float] = None
    severity: str
    rule_reference: Optional[str] = None
    rule_id: Optional[str] = None
    title: Optional[str] = None
    detected: Optional[str] = None
    expected: Optional[str] = None
    recommendation: Optional[str] = None
    crop_path: Optional[str] = None
    image_id: Optional[str] = None
    image_type: Optional[str] = None
    bounding_box: Optional[Dict[str, Any]] = None
    decisions: List[FindingDecisionResponse] = []

    what_was_checked: Optional[str] = None
    what_was_found: Optional[str] = None
    why_flagged: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class InspectionDetailResponse(BaseModel):
    inspection_id: str
    status: str
    product: Optional[ProductSchema] = None
    declarations: Optional[Dict[str, DeclarationField]] = None
    findings: List[FindingResponse] = []
    evidence: List[EvidenceResponse] = []
    images: List[ImageDetailResponse] = []
    image_url: Optional[str] = None
    original_image_url: Optional[str] = None
    enhanced_image_url: Optional[str] = None
    risk: Optional[Dict[str, Any]] = None
    inspector_review: Dict[str, Any] = {"status": "PENDING"}
    compliance_assessment: Optional[Dict[str, Any]] = None
    approved: Optional[bool] = None
    compliance_score: Optional[float] = None
    risk_score: Optional[float] = None
    risk_level: Optional[str] = None
    summary: Optional[Dict[str, Any]] = None
    image_quality: Optional[Dict[str, Any]] = None
    image_enhancement: Optional[Dict[str, Any]] = None
    florence_visual: Optional[Dict[str, Any]] = None
    evidence_verification: Optional[Dict[str, Any]] = None
    mrp_tampering: Optional[Dict[str, Any]] = None
    receipt_cross_check: Optional[Dict[str, Any]] = None
    readability: Optional[Dict[str, Any]] = None
    product_passport: Optional[Dict[str, Any]] = None
    shop_history: Optional[Dict[str, Any]] = None
    confidence_breakdown: Optional[Dict[str, Any]] = None

    model_config = ConfigDict(from_attributes=True)

