from datetime import datetime
from typing import List, Optional, TYPE_CHECKING
from sqlalchemy import String, Integer, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.image import Image
    from app.models.product import Product
    from app.models.ocr_result import OCRResult
    from app.models.finding import Finding


class Inspection(Base):
    __tablename__ = "inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inspection_id: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    inspector_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    inspection_type: Mapped[Optional[str]] = mapped_column(String(50), default="ROUTINE")
    location: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="CREATED", nullable=False)
    risk_score: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    risk_level: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )

    # Relationships
    images: Mapped[List["Image"]] = relationship("Image", back_populates="inspection", cascade="all, delete-orphan")
    product: Mapped[Optional["Product"]] = relationship("Product", back_populates="inspection", uselist=False, cascade="all, delete-orphan")
    ocr_results: Mapped[List["OCRResult"]] = relationship("OCRResult", back_populates="inspection", cascade="all, delete-orphan")
    findings: Mapped[List["Finding"]] = relationship("Finding", back_populates="inspection", cascade="all, delete-orphan")