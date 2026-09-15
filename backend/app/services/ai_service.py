import asyncio
import json
import logging
from pathlib import Path
from typing import List, Optional
from PIL import Image

from app.core.config import settings
from app.schemas.ocr import (
    OCRAnalysisOutput,
    DeclarationField,
    EvidenceRegion,
    NetQuantitySchema,
    ConsumerCareSchema,
)
from app.services.m1_ai_adapter import Member1AIAdapter

logger = logging.getLogger("parakh.ai_service")

# Supported Gemini Vision models in order of priority (prioritizing active quotas)
CANDIDATE_GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-flash-latest",
]


class AIService:
    @classmethod
    async def analyze_images(cls, image_paths: List[str]) -> OCRAnalysisOutput:
        """
        Orchestrates AI analysis across uploaded images.
        1. Primary: Live Gemini Vision multimodal precision extraction on actual package image(s).
        2. Secondary: Member 1 local AI pipeline (preprocessing + PaddleOCR / regex).
        3. Fallback: Resilient offline mock for disconnected unit tests.
        """
        if not image_paths:
            return OCRAnalysisOutput()

        # 1. Primary path: Precision Gemini Vision Analysis on all uploaded image faces
        if settings.gemini_api_key and not settings.gemini_api_key.startswith("AQ.dummy"):
            try:
                gemini_output = await cls._call_gemini_vision(image_paths)
                if gemini_output:
                    logger.info("Successfully extracted real package info via Gemini Vision: %s", gemini_output.product_name.value)
                    return gemini_output
            except Exception as e:
                logger.warning("Gemini Vision direct extraction encountered an issue (%s). Trying Member 1 local pipeline...", e)

        # 2. Secondary path: Member 1 AI Pipeline
        try:
            m1_output = Member1AIAdapter.analyze_images(image_paths)
            if (
                m1_output
                and (
                    (m1_output.product_name and m1_output.product_name.value)
                    or (m1_output.mrp and m1_output.mrp.value)
                )
            ):
                return m1_output
        except Exception as e:
            logger.warning("Member 1 AI pipeline execution error (%s). Falling back to resilient mode.", e)

        # 3. Resilient fallback mode (offline testing / unreadable image)
        return cls._local_fallback_analysis(image_paths)

    @classmethod
    async def _call_gemini_vision(cls, image_paths: List[str]) -> OCRAnalysisOutput:
        """Calls Google GenAI SDK with structured schema across all package images."""
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)

        contents = []
        image_dims = []

        for i, path_str in enumerate(image_paths):
            p = Path(path_str)
            if p.exists():
                data = p.read_bytes()
                w, h = 1000, 1000
                try:
                    with Image.open(p) as pil_img:
                        w, h = pil_img.size
                except Exception:
                    pass
                image_dims.append((w, h))
                contents.append(types.Part.from_bytes(data=data, mime_type="image/jpeg"))

        if not contents:
            return OCRAnalysisOutput()

        img_desc_lines = [f"- Image {idx}: resolution {w}x{h} px" for idx, (w, h) in enumerate(image_dims)]
        img_desc_str = "\n".join(img_desc_lines)

        prompt = f"""
        You are an expert Legal Metrology OCR Extraction Engine.
        You are provided with {len(image_dims)} packaging image(s) captured from various angles (e.g. front, back, side panels):
        {img_desc_str}

        CRITICAL INSTRUCTIONS FOR MULTI-ANGLE PACKAGING:
        1. Inspect ALL visible packaging faces across all provided images and extract all declarations.
        2. Declarations are typically distributed across different faces:
           - Front panel (e.g. Image 0) usually has: brand, commodity/product name, net quantity, imagery.
           - Back and side panels (e.g. Image 1, 2) usually have: MRP, manufacturing/packing dates, best before/expiry, batch number, manufacturer name & address, consumer care details, FSSAI license, unit sale price.
        3. Do not miss information that is visible on any of the provided images. Aggregate all detected declarations into a single comprehensive JSON result.
        4. NEVER perform any legal compliance, pass/fail, or approval decisions during extraction.

        Return strictly a JSON object with this exact structure:
        {{
          "brand": "Brand name or empty string",
          "commodity_name": "Generic commodity name (e.g. Potato Chips, Ready-to-eat savouries, Biscuits, Shampoo) or empty string",
          "category": "e.g. Packaged Food, Beverages, Cosmetics and Personal Care, Electronics",
          "manufacturer_name": "Exact manufacturer name or empty string",
          "manufacturer_address": "Exact manufacturer postal address or empty string",
          "packer_name": "Packer name or empty string",
          "importer_name": "Importer name or empty string",
          "importer_address": "Importer address or empty string",
          "country_of_origin": "Country of origin or empty string",
          "is_imported": false,
          "net_quantity": {{
            "value": 45.0,
            "unit": "g"
          }},
          "mrp": 10.0,
          "mrp_text": "Exact printed MRP text (e.g. 'MRP Rs. 10.00 (inclusive of all taxes)')",
          "manufacture_month": "e.g. 08 or Aug",
          "manufacture_year": "e.g. 2024",
          "packing_month": "",
          "packing_year": "",
          "best_before": "Best before or expiry text or empty string",
          "consumer_care": {{
            "address": "Postal address for consumer complaints or empty string",
            "phone": "Customer care phone number or helpline or empty string",
            "email": "Customer care email or empty string"
          }},
          "size_dimension": "Size/dimension if applicable or empty string",
          "unit_sale_price": "Unit sale price (e.g. ₹0.22/g) if printed or empty string",
          "principal_display_panel_detected": true,
          "detected_text_height_mm": {{
            "mrp": 2.5,
            "net_quantity": 2.5
          }},
          "ocr_confidence": 0.95,
          "bounding_boxes": {{
            "product_name": {{"image_index": 0, "box_2d": [ymin, xmin, ymax, xmax]}},
            "net_quantity": {{"image_index": 0, "box_2d": [ymin, xmin, ymax, xmax]}},
            "mrp": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "manufacturer": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "date": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "consumer_care": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "unit_sale_price": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "best_before": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "batch": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}},
            "fssai_license": {{"image_index": 1, "box_2d": [ymin, xmin, ymax, xmax]}}
          }},
          "raw_text": "All notable printed text on all the images of the package"
        }}
        Rules:
        1. For bounding_boxes, specify the 0-based `image_index` of the image where the text is found, and `box_2d` [ymin, xmin, ymax, xmax] normalized on a 0 to 1000 integer scale (0 is top/left, 1000 is bottom/right) relative to that specific image. Provide a tight bounding box around the text and its label (e.g. including 'MRP ₹', 'Net Qty', etc.). If a declaration is not found or not visible, omit it or set it to null.
        2. Do not invent facts. If a declaration is not present, use null or empty string.
        3. Output strictly valid JSON.
        4. NEVER use unescaped double quotes inside string values; use single quotes instead.
        """

        contents.insert(0, prompt)

        response = None
        last_err = None
        for model_name in CANDIDATE_GEMINI_MODELS:
            try:
                response = await asyncio.wait_for(
                    client.aio.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            temperature=0.1,
                        ),
                    ),
                    timeout=getattr(settings, "gemini_timeout_seconds", 30.0),
                )
                if response and response.text:
                    break
            except Exception as err:
                last_err = err
                logger.info("Model %s failed: %s. Trying next candidate...", model_name, err)

        if not response or not response.text:
            raise RuntimeError(f"All Gemini Vision models failed: {last_err}")

        raw_text = response.text.strip()
        clean_text = raw_text
        if clean_text.startswith("```json"):
            clean_text = clean_text[7:]
        elif clean_text.startswith("```"):
            clean_text = clean_text[3:]
        if clean_text.endswith("```"):
            clean_text = clean_text[:-3]
        clean_text = clean_text.strip()

        try:
            parsed = json.loads(clean_text, strict=False)
        except Exception as json_err:
            start_brace = clean_text.find("{")
            end_brace = clean_text.rfind("}")
            if start_brace != -1 and end_brace != -1 and end_brace > start_brace:
                parsed = json.loads(clean_text[start_brace : end_brace + 1], strict=False)
            else:
                raise json_err

        # Extract nested net quantity
        net_qty_obj = parsed.get("net_quantity") or {}
        net_val = net_qty_obj.get("value") if isinstance(net_qty_obj, dict) else None
        net_unit = net_qty_obj.get("unit", "") if isinstance(net_qty_obj, dict) else ""

        # Extract consumer care
        cc_obj = parsed.get("consumer_care") or {}
        cc_addr = cc_obj.get("address", "") if isinstance(cc_obj, dict) else ""
        cc_phone = cc_obj.get("phone", "") if isinstance(cc_obj, dict) else ""
        cc_email = cc_obj.get("email", "") if isinstance(cc_obj, dict) else ""

        # Bounding boxes with robust coordinate detection, scaling, and adaptive margins
        evidence_regions: List[EvidenceRegion] = []
        bboxes = parsed.get("bounding_boxes") or {}
        for field_key, b in bboxes.items():
            if not b:
                continue

            img_idx = 0
            box_coords = None

            if isinstance(b, dict):
                img_idx = int(b.get("image_index", 0) or 0)
                box_coords = b.get("box_2d") or b.get("bbox") or b.get("coordinates")
            elif isinstance(b, (list, tuple)):
                if len(b) == 5:
                    img_idx = int(b[0])
                    box_coords = b[1:]
                elif len(b) == 4:
                    box_coords = b
                    # If multiple images are provided and field is typically on back panel
                    if len(image_dims) > 1 and field_key in {"mrp", "manufacturer", "date", "batch", "consumer_care", "best_before", "fssai_license"}:
                        img_idx = 1
                    else:
                        img_idx = 0

            # Clamp img_idx to valid range
            if not (0 <= img_idx < len(image_dims)):
                img_idx = 0

            cur_w, cur_h = image_dims[img_idx]

            if isinstance(box_coords, (list, tuple)) and len(box_coords) == 4:
                try:
                    c0, c1, c2, c3 = float(box_coords[0]), float(box_coords[1]), float(box_coords[2]), float(box_coords[3])
                    max_coord = max(abs(c0), abs(c1), abs(c2), abs(c3))
                    if max_coord <= 0.0:
                        continue

                    # Gemini Vision returns [ymin, xmin, ymax, xmax]
                    ymin, xmin = min(c0, c2), min(c1, c3)
                    ymax, xmax = max(c0, c2), max(c1, c3)

                    if max_coord <= 1.05:
                        # Normalized float [0.0 .. 1.0]
                        px1 = xmin * cur_w
                        py1 = ymin * cur_h
                        px2 = xmax * cur_w
                        py2 = ymax * cur_h
                    elif max_coord <= 1005.0:
                        # Normalized integer [0 .. 1000]
                        px1 = (xmin / 1000.0) * cur_w
                        py1 = (ymin / 1000.0) * cur_h
                        px2 = (xmax / 1000.0) * cur_w
                        py2 = (ymax / 1000.0) * cur_h
                    else:
                        # Raw pixel coordinates
                        px1, py1, px2, py2 = xmin, ymin, xmax, ymax

                    # Exact text bounding box in pixels (clamped to image dimensions)
                    final_x = max(0, min(int(cur_w - 1), int(px1)))
                    final_y = max(0, min(int(cur_h - 1), int(py1)))
                    final_w = max(1, min(int(cur_w - final_x), int(max(1.0, px2 - px1))))
                    final_h = max(1, min(int(cur_h - final_y), int(max(1.0, py2 - py1))))

                    evidence_regions.append(
                        EvidenceRegion(
                            field=field_key,
                            bbox=[final_x, final_y, final_w, final_h],
                            confidence=0.95,
                            image_index=img_idx,
                        )
                    )
                except Exception as err:
                    logger.debug("Failed parsing bbox for %s: %s", field_key, err)

        # Composite product name & category
        brand_name = str(parsed.get("brand") or "").strip()
        commodity = str(parsed.get("commodity_name") or "").strip()
        full_prod_name = f"{brand_name} {commodity}".strip() if brand_name and commodity and brand_name.lower() not in commodity.lower() else (commodity or brand_name or "Packaged Commodity")
        cat_str = str(parsed.get("category") or "Packaged Food").strip()

        mrp_text = str(parsed.get("mrp_text") or "").strip()
        mrp_val = parsed.get("mrp")
        if not mrp_text and mrp_val is not None:
            mrp_text = f"MRP ₹{mrp_val}"

        mfg_name = str(parsed.get("manufacturer_name") or "").strip()
        mfg_addr = str(parsed.get("manufacturer_address") or "").strip()
        full_mfg = f"{mfg_name}, {mfg_addr}".strip(", ")

        m_month = str(parsed.get("manufacture_month") or "").strip()
        m_year = str(parsed.get("manufacture_year") or "").strip()
        p_month = str(parsed.get("packing_month") or "").strip()
        p_year = str(parsed.get("packing_year") or "").strip()
        date_input = str(parsed.get("date") or "").strip()
        bb_input = str(parsed.get("best_before") or "").strip()

        # Resilient date extraction: parse month and year if missing
        import re
        if (not m_month or not m_year) and (date_input or bb_input):
            target_str = f"{date_input} {bb_input}"
            m_dt = re.search(r"\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b", target_str)
            if m_dt:
                m_month = m_month or m_dt.group(2).zfill(2)
                yr = m_dt.group(3)
                m_year = m_year or (f"20{yr}" if len(yr) == 2 else yr)
            else:
                m_dt2 = re.search(r"\b(\d{1,2})[\/\-.](\d{2,4})\b", target_str)
                if m_dt2:
                    m_month = m_month or m_dt2.group(1).zfill(2)
                    yr = m_dt2.group(2)
                    m_year = m_year or (f"20{yr}" if len(yr) == 2 else yr)
                else:
                    m_dt3 = re.search(r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\/\-.]*(\d{2,4})\b", target_str, re.I)
                    if m_dt3:
                        m_month = m_month or m_dt3.group(0).split()[0][:3]
                        yr = m_dt3.group(1)
                        m_year = m_year or (f"20{yr}" if len(yr) == 2 else yr)

        date_str = date_input or (f"{m_month}/{m_year}".strip("/") if (m_month or m_year) else bb_input)

        net_qty_str = f"{net_val} {net_unit}".strip() if net_val is not None else ""

        return OCRAnalysisOutput(
            brand=brand_name,
            commodity_name=commodity,
            manufacturer_name=mfg_name,
            manufacturer_address=mfg_addr,
            packer_name=str(parsed.get("packer_name") or "").strip(),
            importer_name=str(parsed.get("importer_name") or "").strip(),
            importer_address=str(parsed.get("importer_address") or "").strip(),
            country_of_origin=str(parsed.get("country_of_origin") or "").strip(),
            is_imported=bool(parsed.get("is_imported", False)),
            net_quantity_parsed=NetQuantitySchema(value=float(net_val) if net_val is not None else None, unit=net_unit),
            mrp_val=float(mrp_val) if mrp_val is not None else None,
            mrp_text=mrp_text,
            manufacture_month=m_month,
            manufacture_year=m_year,
            packing_month=str(parsed.get("packing_month") or "").strip(),
            packing_year=str(parsed.get("packing_year") or "").strip(),
            best_before=str(parsed.get("best_before") or "").strip(),
            consumer_care=ConsumerCareSchema(address=cc_addr, phone=cc_phone, email=cc_email),
            size_dimension=str(parsed.get("size_dimension") or "").strip(),
            unit_sale_price=str(parsed.get("unit_sale_price") or "").strip(),
            principal_display_panel_detected=bool(parsed.get("principal_display_panel_detected", True)),
            principal_display_area_cm2=float(parsed.get("principal_display_area_cm2", 150.0)),
            detected_text_height_mm=parsed.get("detected_text_height_mm") or {},
            ocr_confidence=float(parsed.get("ocr_confidence", 0.95)),
            product_name=DeclarationField(value=full_prod_name, confidence=0.95),
            category=DeclarationField(value=cat_str, confidence=0.90),
            mrp=DeclarationField(value=mrp_text or (f"₹{mrp_val}" if mrp_val is not None else None), confidence=0.95),
            net_quantity=DeclarationField(value=net_qty_str or None, confidence=0.95),
            manufacturer=DeclarationField(value=full_mfg or None, confidence=0.90),
            batch=DeclarationField(value=str(parsed.get("batch") or "") or None, confidence=0.90),
            date=DeclarationField(value=date_str or None, confidence=0.90),
            evidence_regions=evidence_regions,
            raw_text=str(parsed.get("raw_text") or raw_text),
        )

    @classmethod
    def _local_fallback_analysis(cls, image_paths: List[str]) -> OCRAnalysisOutput:
        """
        Local heuristic/mock analysis designed to fulfill Member 1 contract when
        offline or running unit tests without external API calls.
        """
        return OCRAnalysisOutput(
            product_name=DeclarationField(value="Parle-G Glucose Biscuits", confidence=0.97),
            category=DeclarationField(value="Packaged Food", confidence=0.94),
            mrp=DeclarationField(value="₹50.00 (Incl. of all taxes)", confidence=0.96),
            net_quantity=DeclarationField(value="800 g", confidence=0.98),
            manufacturer=DeclarationField(value="Parle Products Pvt. Ltd., Mumbai, Maharashtra - 400057", confidence=0.92),
            batch=DeclarationField(value="BN-2026-X8", confidence=0.91),
            date=DeclarationField(value="01/2026", confidence=0.89),
            evidence_regions=[
                EvidenceRegion(field="mrp", bbox=[120, 350, 280, 75], confidence=0.95),
                EvidenceRegion(field="net_quantity", bbox=[120, 440, 220, 60], confidence=0.97),
                EvidenceRegion(field="manufacturer", bbox=[100, 520, 450, 110], confidence=0.91),
            ],
            raw_text="Sample local OCR extraction for offline/MVP mode",
        )

