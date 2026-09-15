from datetime import datetime
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Integer, DateTime, Text, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.user import User


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    report_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    inspection_id: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    
    # Reporter details
    reporter_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    reporter_mobile: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    # Shop & Location details
    shop_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True, index=True)
    shopkeeper_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    shop_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    latitude: Mapped[Optional[float]] = mapped_column(nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # Consumer Real Geolocation & Proximity Verification
    consumer_latitude: Mapped[Optional[float]] = mapped_column(nullable=True)
    consumer_longitude: Mapped[Optional[float]] = mapped_column(nullable=True)
    consumer_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    shop_proximity_distance: Mapped[Optional[float]] = mapped_column(nullable=True)
    shop_location_status: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    # Product details
    product_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    brand: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    barcode: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    batch_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # Pricing & Violation
    mrp: Mapped[Optional[float]] = mapped_column(nullable=True)
    charged_price: Mapped[Optional[float]] = mapped_column(nullable=True)
    excess_amount: Mapped[Optional[float]] = mapped_column(nullable=True)
    violation_type: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    purchase_date: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    purchase_time: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    reason: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)

    # Jurisdiction Routing & Status
    status: Mapped[str] = mapped_column(String(50), default="SUBMITTED", nullable=False, index=True)
    priority: Mapped[str] = mapped_column(String(50), default="MEDIUM", nullable=False)
    priority_reasons: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    assigned_state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    assigned_city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    assigned_authority: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    assigned_inspector_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

    # Evidence & Audit Logs (stored as JSON text)
    evidence_items: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    action_logs: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ocr_analysis: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="reports")
