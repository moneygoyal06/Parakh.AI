from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict, Field


class DeclarationField(BaseModel):
    value: Optional[str] = None
    confidence: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)


class EvidenceRegion(BaseModel):
    field: Optional[str] = None
    bbox: List[int] = []  # [x, y, width, height]
    confidence: Optional[float] = None
    image_index: int = 0
    image_id: Optional[str] = None


class NetQuantitySchema(BaseModel):
    value: Optional[float] = None
    unit: str = ""


class ConsumerCareSchema(BaseModel):
    address: str = ""
    phone: str = ""
    email: str = ""

    @property
    def value(self) -> str:
        parts = [self.phone, self.email, self.address]
        return " ".join(p for p in parts if p).strip()


class OCRAnalysisOutput(BaseModel):
    # Core Step 1 Legal Metrology JSON Contract fields
    brand: str = ""
    commodity_name: str = ""
    manufacturer_name: str = ""
    manufacturer_address: str = ""
    packer_name: str = ""
    importer_name: str = ""
    importer_address: str = ""
    country_of_origin: str = ""
    is_imported: bool = False
    net_quantity_parsed: NetQuantitySchema = Field(default_factory=NetQuantitySchema)
    mrp_val: Optional[float] = None
    mrp_text: str = ""
    manufacture_month: str = ""
    manufacture_year: str = ""
    packing_month: str = ""
    packing_year: str = ""
    best_before: str = ""
    consumer_care: ConsumerCareSchema = Field(default_factory=ConsumerCareSchema)
    size_dimension: str = ""
    unit_sale_price: str = ""
    principal_display_panel_detected: bool = True
    principal_display_area_cm2: float = 150.0
    detected_text_height_mm: Dict[str, float] = Field(default_factory=dict)
    ocr_confidence: float = 0.95

    # Standard backward-compatible schema fields
    product_name: DeclarationField = DeclarationField()
    category: DeclarationField = DeclarationField()
    mrp: DeclarationField = DeclarationField()
    net_quantity: DeclarationField = DeclarationField()
    manufacturer: DeclarationField = DeclarationField()
    batch: DeclarationField = DeclarationField()
    date: DeclarationField = DeclarationField()
    evidence_regions: List[EvidenceRegion] = []
    raw_text: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

    def to_packet_dict(self) -> Dict[str, Any]:
        """Produces exact JSON representation for LegalMetrologyRuleEngine."""
        import re

        def _parse_num(val_str: Optional[str]) -> Optional[float]:
            if not val_str:
                return None
            match = re.search(r"\d+(?:\.\d+)?", str(val_str))
            if match:
                try:
                    return float(match.group(0))
                except (ValueError, TypeError):
                    pass
            return None

        return {
            "brand": self.brand or (self.product_name.value or "").split()[0] if self.product_name.value else "",
            "commodity_name": self.commodity_name or self.product_name.value or "",
            "category": self.category.value or "Packaged Food",
            "manufacturer_name": self.manufacturer_name or (self.manufacturer.value or "").split(",")[0] if self.manufacturer.value else "",
            "manufacturer_address": self.manufacturer_address or (", ".join((self.manufacturer.value or "").split(",")[1:]) if "," in (self.manufacturer.value or "") else (self.manufacturer.value or "")),
            "packer_name": self.packer_name,
            "importer_name": self.importer_name,
            "importer_address": self.importer_address,
            "country_of_origin": self.country_of_origin,
            "is_imported": self.is_imported,
            "net_quantity": {
                "value": self.net_quantity_parsed.value if self.net_quantity_parsed.value is not None else (
                    _parse_num(self.net_quantity.value)
                ),
                "unit": self.net_quantity_parsed.unit or (
                    "".join(c for c in (self.net_quantity.value or "") if c.isalpha())
                ),
            },
            "mrp": self.mrp_val if self.mrp_val is not None else (
                _parse_num(self.mrp.value)
            ),
            "mrp_text": self.mrp_text or (self.mrp.value or ""),
            "manufacture_month": self.manufacture_month or (
                re.search(r"\b(?:0?[1-9]|1[0-2])\b", self.date.value or "").group(0).zfill(2)
                if (not self.manufacture_month and self.date.value and "/" in self.date.value)
                else ""
            ),
            "manufacture_year": self.manufacture_year or (
                re.search(r"\b(?:20\d{2}|\d{2})\b", self.date.value or "").group(0)
                if (not self.manufacture_year and self.date.value)
                else ""
            ),
            "packing_month": self.packing_month,
            "packing_year": self.packing_year,
            "best_before": self.best_before,
            "date": self.date.value or "",
            "consumer_care": {
                "address": self.consumer_care.address,
                "phone": self.consumer_care.phone,
                "email": self.consumer_care.email,
            },
            "size_dimension": self.size_dimension,
            "unit_sale_price": self.unit_sale_price,
            "principal_display_panel_detected": self.principal_display_panel_detected,
            "principal_display_area_cm2": self.principal_display_area_cm2,
            "detected_text_height_mm": self.detected_text_height_mm,
            "ocr_confidence": self.ocr_confidence,
            "raw_text": self.raw_text or "",
        }
