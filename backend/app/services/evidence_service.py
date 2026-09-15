import cv2
import logging
from pathlib import Path
from typing import List, Optional, Dict
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.finding import Finding
from app.models.image import Image
from app.models.evidence import Evidence
from app.schemas.ocr import EvidenceRegion
from app.services.m4_evidence_adapter import Member4EvidenceAdapter
from app.utils.file_storage import save_crop_region

logger = logging.getLogger("parakh.evidence_service")

# Field alias map for resolving bounding boxes
FIELD_ALIASES: Dict[str, List[str]] = {
    "mrp": ["mrp", "price", "mrp_text"],
    "net_quantity": ["net_quantity", "weight", "net_qty"],
    "manufacturer": ["manufacturer", "manufacturer_name", "packer_name", "mfg", "packer", "manufacturer_address"],
    "product_name": ["product_name", "commodity_name", "brand", "principal_display_panel"],
    "date_information": ["date", "date_information", "packing_date", "mfd", "pkd", "manufacture_date", "best_before", "expiry"],
    "consumer_care": ["consumer_care", "contact", "helpline", "email", "phone", "customer_care"],
    "best_before": ["best_before", "expiry", "use_by", "date", "date_information"],
    "unit_sale_price": ["unit_sale_price", "usp", "mrp"],
    "size_dimension": ["size_dimension", "dimension", "size", "net_quantity"],
    "principal_display_panel": ["principal_display_panel", "pdp", "product_name"],
    "font_size": ["font_size", "mrp", "net_quantity"],
    "importer_declarations": ["importer_name", "country_of_origin", "importer", "manufacturer"],
    "batch": ["batch", "batch_number", "lot_number"],
    "fssai_license": ["fssai_license", "fssai_license_number", "fssai", "manufacturer"],
    "fssai_license_number": ["fssai_license_number", "fssai_license", "fssai", "manufacturer"],
}


class EvidenceService:
    @staticmethod
    def process_and_save_evidence(
        db: Session,
        findings: List[Finding],
        images: List[Image],
        regions: List[EvidenceRegion],
    ) -> List[Evidence]:
        """
        Guarantees that every finding has a high-resolution visual evidence crop with padding
        and crisp red outline, cropped directly from the corresponding package angle/panel image.
        """
        if not images or not findings:
            return []

        evidence_records: List[Evidence] = []

        # Cache image dimensions and locate front / back images
        image_dims: Dict[int, tuple] = {}
        for img in images:
            p = Path(img.file_path)
            w, h = img.width or 800, img.height or 800
            if p.is_file():
                try:
                    cv_img = cv2.imread(str(p))
                    if cv_img is not None:
                        h, w = cv_img.shape[:2]
                except Exception:
                    pass
            image_dims[img.id] = (w, h)

        front_image = next((img for img in images if (img.image_type or "").upper() == "FRONT"), images[0])
        back_image = next((img for img in images if (img.image_type or "").upper() == "BACK"), None)

        # Build map of normalized field to EvidenceRegion
        region_by_field: Dict[str, EvidenceRegion] = {}
        for r in regions:
            if r.field and r.bbox and len(r.bbox) == 4:
                norm_f = r.field.strip().lower()
                region_by_field[norm_f] = r

        # Helper to get default panel region if declaration is missing on packet
        def get_fallback_bbox(field: str, w: int, h: int) -> List[int]:
            f = field.lower()
            if "mrp" in f or "price" in f:
                return [int(w * 0.45), int(h * 0.60), int(w * 0.50), int(h * 0.28)]
            elif "quantity" in f or "weight" in f:
                return [int(w * 0.08), int(h * 0.60), int(w * 0.45), int(h * 0.28)]
            elif "manufacturer" in f or "packer" in f:
                return [int(w * 0.05), int(h * 0.70), int(w * 0.90), int(h * 0.26)]
            elif "consumer" in f or "care" in f or "contact" in f:
                return [int(w * 0.40), int(h * 0.45), int(w * 0.55), int(h * 0.35)]
            elif "date" in f or "pkd" in f or "mfd" in f:
                return [int(w * 0.35), int(h * 0.55), int(w * 0.55), int(h * 0.25)]
            elif "product" in f or "commodity" in f or "brand" in f:
                return [int(w * 0.10), int(h * 0.08), int(w * 0.80), int(h * 0.35)]
            return [int(w * 0.15), int(h * 0.20), int(w * 0.70), int(h * 0.50)]

        for finding in findings:
            field_key = finding.field.strip().lower()
            matched_region: Optional[EvidenceRegion] = None

            # 1. Direct match
            if field_key in region_by_field:
                matched_region = region_by_field[field_key]

            # 2. Check aliases
            if not matched_region:
                aliases = FIELD_ALIASES.get(field_key, [])
                for a in aliases:
                    if a in region_by_field:
                        matched_region = region_by_field[a]
                        break

            # 3. Determine target image and bounding box
            if matched_region:
                img_idx = matched_region.image_index
                if 0 <= img_idx < len(images):
                    target_image = images[img_idx]
                else:
                    target_image = images[0]
                target_w, target_h = image_dims.get(target_image.id, (800, 800))
                chosen_bbox = [int(v) for v in matched_region.bbox]
            else:
                # Statutory omission proof: pick most relevant package face
                if field_key in {"product_name", "principal_display_panel"}:
                    target_image = front_image
                elif back_image:
                    target_image = back_image
                elif len(images) > 1:
                    target_image = images[1]
                else:
                    target_image = images[0]

                target_w, target_h = image_dims.get(target_image.id, (800, 800))
                chosen_bbox = get_fallback_bbox(field_key, target_w, target_h)

            # In evidence, always crop directly from the original photo for authentic pixel fidelity
            try:
                crop_path, highlighted_path = Member4EvidenceAdapter.generate_evidence(
                    image_path=target_image.file_path,
                    bbox=chosen_bbox,
                    output_dir=settings.crops_dir,
                    finding_id=f"{finding.finding_id}_{target_image.image_id}",
                    is_xywh=True,
                )
                final_crop_path = (highlighted_path or crop_path)
            except Exception as e:
                logger.warning("Visual evidence generation fallback for %s: %s", finding.finding_id, e)
                final_crop_path = save_crop_region(
                    image_path=target_image.file_path,
                    bbox=chosen_bbox,
                    crop_prefix=f"{finding.finding_id}_{target_image.image_id}",
                )

            if final_crop_path:
                final_crop_path = str(final_crop_path).replace("\\", "/")

            rec = Evidence(
                finding_id=finding.id,
                image_id=target_image.id,
                x=chosen_bbox[0],
                y=chosen_bbox[1],
                width=chosen_bbox[2],
                height=chosen_bbox[3],
                crop_path=final_crop_path,
            )
            db.add(rec)
            evidence_records.append(rec)

        db.commit()
        for e in evidence_records:
            db.refresh(e)
        return evidence_records
