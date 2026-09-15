from datetime import datetime
from typing import List, Optional, Any, Dict
from sqlalchemy import String, Integer, Float, DateTime, Text, JSON, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class SupplyInspection(Base):
    __tablename__ = "supply_inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    supply_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    supplier: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    inspector_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    inspector_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="CREATED", nullable=False)
    
    total_products: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processed_products: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_products: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    high_risk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    medium_risk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    low_risk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_stage: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    products: Mapped[List["SupplyProduct"]] = relationship(
        "SupplyProduct",
        back_populates="supply_inspection",
        cascade="all, delete-orphan",
        order_by="desc(SupplyProduct.risk_score)",
    )


class SupplyProduct(Base):
    __tablename__ = "supply_products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    supply_inspection_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("supply_inspections.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    product_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    image_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    product_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="READY", nullable=False)

    risk_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    risk_level: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Rich analysis payload (declarations, rule findings, explainable score breakdown)
    declarations: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    findings: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    score_breakdown: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)

    # Inspector human-in-the-loop decision
    inspector_decision: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    inspector_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationship
    supply_inspection: Mapped["SupplyInspection"] = relationship("SupplyInspection", back_populates="products")
