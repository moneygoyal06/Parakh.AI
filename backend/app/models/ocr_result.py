from datetime import datetime
from typing import Optional, Any, TYPE_CHECKING
from sqlalchemy import Integer, String, Text, Float, JSON, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.inspection import Inspection
    from app.models.image import Image


class OCRResult(Base):
    __tablename__ = "ocr_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inspection_id: Mapped[int] = mapped_column(Integer, ForeignKey("inspections.id", ondelete="CASCADE"), nullable=False)
    image_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("images.id", ondelete="SET NULL"), nullable=True)

    product_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    mrp: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    mrp_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    net_quantity: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    net_quantity_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    manufacturer: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    manufacturer_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    batch_number: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    batch_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    date_information: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    date_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    raw_json: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    inspection: Mapped["Inspection"] = relationship("Inspection", back_populates="ocr_results")
    image: Mapped[Optional["Image"]] = relationship("Image", back_populates="ocr_results")
