from typing import Optional
from sqlalchemy.orm import Session

from app.models.ocr_result import OCRResult
from app.models.product import Product
from app.models.inspection import Inspection
from app.schemas.ocr import OCRAnalysisOutput


class OCRService:
    @staticmethod
    def save_ocr_output(
        db: Session,
        inspection: Inspection,
        ocr_data: OCRAnalysisOutput,
        image_id: Optional[int] = None,
        pipeline_v2_metadata: Optional[dict] = None,
    ) -> OCRResult:
        """
        Stores structured OCR extraction in database:
        - Validates and preserves raw JSON
        - Stores individual declaration values and respective confidence scores
        - Creates/updates Product record attached to inspection
        """
        # 1. Update or create product record
        product_name = ocr_data.product_name.value
        category = ocr_data.category.value or inspection.category
        net_qty = ocr_data.net_quantity.value

        if product_name or category or net_qty:
            product = db.query(Product).filter(Product.inspection_id == inspection.id).first()
            if not product:
                product = Product(
                    inspection_id=inspection.id,
                    name=product_name,
                    category=category,
                    pack_size=net_qty,
                )
                db.add(product)
            else:
                if product_name:
                    product.name = product_name
                if category:
                    product.category = category
                if net_qty:
                    product.pack_size = net_qty

        # Merge metadata into raw_json
        raw_dict = ocr_data.model_dump()
        if pipeline_v2_metadata:
            raw_dict["pipeline_v2"] = pipeline_v2_metadata

        # 2. Persist OCR result
        record = OCRResult(
            inspection_id=inspection.id,
            image_id=image_id,
            product_name=ocr_data.product_name.value,
            category=ocr_data.category.value,
            mrp=ocr_data.mrp.value,
            mrp_confidence=ocr_data.mrp.confidence,
            net_quantity=ocr_data.net_quantity.value,
            net_quantity_confidence=ocr_data.net_quantity.confidence,
            manufacturer=ocr_data.manufacturer.value,
            manufacturer_confidence=ocr_data.manufacturer.confidence,
            batch_number=ocr_data.batch.value,
            batch_confidence=ocr_data.batch.confidence,
            date_information=ocr_data.date.value,
            date_confidence=ocr_data.date.confidence,
            raw_json=raw_dict,
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return record
