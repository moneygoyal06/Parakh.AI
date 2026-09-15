from datetime import datetime
from typing import Optional, List, Any
from pydantic import BaseModel, ConfigDict, Field


class ReportCreate(BaseModel):
    # Reporter
    reporter_name: Optional[str] = None
    reporter_mobile: Optional[str] = None

    # Shop & Location
    shop_name: Optional[str] = None
    shopkeeper_name: Optional[str] = None
    shop_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location: Optional[str] = None

    # Product
    product_name: Optional[str] = None
    brand: Optional[str] = None
    category: Optional[str] = None
    barcode: Optional[str] = None
    batch_number: Optional[str] = None

    # Violation & Price
    violation_type: Optional[str] = "MRP Overcharging"
    mrp: Optional[float] = None
    charged_price: Optional[float] = None
    excess_amount: Optional[float] = None
    purchase_date: Optional[str] = None
    purchase_time: Optional[str] = None
    reason: Optional[str] = "Misleading MRP / Overcharging (Rule 4)"
    description: Optional[str] = "Suspected overcharging beyond printed MRP"

    # Consumer Real Geolocation
    consumer_latitude: Optional[float] = None
    consumer_longitude: Optional[float] = None
    consumer_address: Optional[str] = None

    # Evidence & Inspection Link
    inspection_id: Optional[str] = None
    evidence_items: Optional[List[dict]] = None
    ocr_analysis: Optional[dict] = None


class ReportActionCreate(BaseModel):
    action: str = Field(..., description="Action name e.g. STATUS_UPDATE, PHYSICAL_VERIFICATION_REQUESTED, FIELD_INSPECTION_MARKED")
    status: Optional[str] = None
    note: Optional[str] = None
    inspector_name: Optional[str] = None


class ReportResponse(BaseModel):
    id: int
    report_id: str
    user_id: int
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    inspection_id: Optional[str] = None

    reporter_name: Optional[str] = None
    reporter_mobile: Optional[str] = None

    shop_name: Optional[str] = None
    shopkeeper_name: Optional[str] = None
    shop_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location: Optional[str] = None

    # Consumer Real Geolocation & Proximity Check
    consumer_latitude: Optional[float] = None
    consumer_longitude: Optional[float] = None
    consumer_address: Optional[str] = None
    shop_proximity_distance: Optional[float] = None
    shop_location_status: Optional[str] = None

    product_name: Optional[str] = None
    brand: Optional[str] = None
    category: Optional[str] = None
    barcode: Optional[str] = None
    batch_number: Optional[str] = None

    violation_type: Optional[str] = None
    mrp: Optional[float] = None
    charged_price: Optional[float] = None
    excess_amount: Optional[float] = None
    purchase_date: Optional[str] = None
    purchase_time: Optional[str] = None
    reason: str
    description: str

    status: str
    priority: Optional[str] = "MEDIUM"
    priority_reasons: Optional[List[str]] = None
    assigned_state: Optional[str] = None
    assigned_city: Optional[str] = None
    assigned_authority: Optional[str] = None

    evidence_items: Optional[List[dict]] = None
    action_logs: Optional[List[dict]] = None
    ocr_analysis: Optional[dict] = None

    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)
