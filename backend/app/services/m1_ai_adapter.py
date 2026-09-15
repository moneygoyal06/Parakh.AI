"""
services/m1_ai_adapter.py — Adapter isolating Member 1 AI/OCR package
and normalizing its ScanResult into the central backend's OCRAnalysisOutput contract.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import List, Optional

from app.ai.pipeline import process_image
from app.ai.schemas.output import ScanResult
from app.schemas.ocr import (
    OCRAnalysisOutput,
    DeclarationField,
    EvidenceRegion as BackendEvidenceRegion,
)

logger = logging.getLogger("parakh.m1_ai_adapter")


class Member1AIAdapter:
    """
    Adapter bridging Member 1's AI Label Scanner module to PARAKH AI's core backend.
    Converts coordinate systems, maps field names, and normalizes confidence scores.
    """

    @classmethod
    def analyze_image(cls, image_path: str, image_index: int = 0) -> OCRAnalysisOutput:
        """Runs Member 1 pipeline on a single image and converts output."""
        logger.info("Executing Member 1 AI Label Scanner on image [%d]: %s", image_index, image_path)
        scan: ScanResult = process_image(image_path)
        return cls._normalize_scan_result(scan, image_index=image_index)

    @classmethod
    def analyze_images(cls, image_paths: List[str]) -> OCRAnalysisOutput:
        """
        Processes ALL uploaded images across multiple package angles.
        Aggregates detected statutory declarations and preserves image_index per evidence region.
        """
        if not image_paths:
            return OCRAnalysisOutput()

        if len(image_paths) == 1:
            return cls.analyze_image(image_paths[0], image_index=0)

        # Process each view and aggregate
        results: List[OCRAnalysisOutput] = []
        for idx, path in enumerate(image_paths):
            try:
                res = cls.analyze_image(path, image_index=idx)
                results.append(res)
            except Exception as e:
                logger.warning("Member 1 failed processing image %d (%s): %s", idx, path, e)

        if not results:
            return OCRAnalysisOutput()

        # Combine results prioritizing most confident non-empty field values
        combined = results[0]
        all_regions = list(combined.evidence_regions)
        raw_texts = [f"--- Image 0 ---\n{combined.raw_text or ''}"]

        field_names = ["product_name", "category", "mrp", "net_quantity", "manufacturer", "batch", "date"]

        for idx, res in enumerate(results[1:], start=1):
            raw_texts.append(f"--- Image {idx} ---\n{res.raw_text or ''}")
            all_regions.extend(res.evidence_regions)

            for f_name in field_names:
                cur_f: DeclarationField = getattr(combined, f_name)
                new_f: DeclarationField = getattr(res, f_name)
                
                # If current is empty or new one has higher confidence and has a value
                if (not cur_f or not cur_f.value) and (new_f and new_f.value):
                    setattr(combined, f_name, new_f)
                elif (cur_f and cur_f.value and new_f and new_f.value):
                    if (new_f.confidence or 0.0) > (cur_f.confidence or 0.0):
                        setattr(combined, f_name, new_f)

        combined.evidence_regions = all_regions
        combined.raw_text = "\n\n".join(raw_texts)
        return combined

    @classmethod
    def _normalize_scan_result(cls, scan: ScanResult, image_index: int = 0) -> OCRAnalysisOutput:
        """
        Converts Member 1 ScanResult into backend OCRAnalysisOutput:
        - Bounding boxes: [x1, y1, x2, y2] -> [x, y, width, height]
        - Formats MRP, Net Qty, Dates, Manufacturers, Batch numbers
        - Sets image_index on each evidence region
        - Preserves raw ScanResult JSON
        """
        # 1. Product Name & Category
        prod_val = scan.product_name.strip() if scan.product_name else None
        prod_conf = round(scan.overall_confidence, 3) if prod_val else None

        cat_val = scan.category.strip() if scan.category else None
        cat_conf = 0.90 if cat_val else None

        # 2. MRP Field
        mrp_val = None
        mrp_conf = None
        if scan.mrp and scan.mrp.value is not None:
            curr = "₹" if scan.mrp.currency == "INR" else f"{scan.mrp.currency} "
            # If integer, format without decimals; otherwise 2 decimal places
            val_num = scan.mrp.value
            val_str = f"{val_num:.2f}" if val_num % 1 != 0 else f"{int(val_num)}"
            mrp_val = f"{curr}{val_str}"
            mrp_conf = round(scan.mrp.confidence, 3)

        # 3. Net Quantity Field
        net_val = None
        net_conf = None
        if scan.net_quantity and scan.net_quantity.value is not None:
            val_num = scan.net_quantity.value
            val_str = f"{val_num:.2f}" if val_num % 1 != 0 else f"{int(val_num)}"
            unit_str = scan.net_quantity.unit or "g"
            net_val = f"{val_str} {unit_str}"
            net_conf = round(scan.net_quantity.confidence, 3)

        # 4. Manufacturer Field
        mfg_val = scan.manufacturer.text.strip() if scan.manufacturer and scan.manufacturer.text else None
        mfg_conf = round(scan.manufacturer.confidence, 3) if mfg_val else None

        # 5. Batch Number Field
        batch_val = scan.batch_number.text.strip() if scan.batch_number and scan.batch_number.text else None
        batch_conf = round(scan.batch_number.confidence, 3) if batch_val else None

        # 6. Date Information Field
        date_val = scan.date_information.text.strip() if scan.date_information and scan.date_information.text else None
        date_conf = round(scan.date_information.confidence, 3) if date_val else None

        # 7. Evidence Regions: [x1, y1, x2, y2] -> [x, y, width, height]
        evidence_regions: List[BackendEvidenceRegion] = []
        for er in scan.evidence_regions:
            b = er.bbox
            if len(b) == 4:
                x1, y1, x2, y2 = b
                x = max(0, int(x1))
                y = max(0, int(y1))
                w = max(1, int(x2 - x1))
                h = max(1, int(y2 - y1))

                # Normalize field name to backend finding fields
                field_name = er.field
                if field_name == "batch_number":
                    field_name = "batch"
                elif field_name == "date_information":
                    field_name = "date"

                evidence_regions.append(
                    BackendEvidenceRegion(
                        field=field_name,
                        bbox=[x, y, w, h],
                        confidence=round(er.confidence, 3),
                        image_index=image_index,
                    )
                )

        raw_json_str = scan.model_dump_json(indent=2)

        return OCRAnalysisOutput(
            product_name=DeclarationField(value=prod_val, confidence=prod_conf),
            category=DeclarationField(value=cat_val, confidence=cat_conf),
            mrp=DeclarationField(value=mrp_val, confidence=mrp_conf),
            net_quantity=DeclarationField(value=net_val, confidence=net_conf),
            manufacturer=DeclarationField(value=mfg_val, confidence=mfg_conf),
            batch=DeclarationField(value=batch_val, confidence=batch_conf),
            date=DeclarationField(value=date_val, confidence=date_conf),
            evidence_regions=evidence_regions,
            raw_text=raw_json_str,
        )
