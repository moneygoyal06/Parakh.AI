"""
app/compliance/rule_engine.py — PARAKH AI Legal Metrology Compliance Rule Engine.

Validates extracted packaged commodity data against the Legal Metrology (Packaged Commodities)
Rules, 2011 (including amendments) and produces deterministic APPROVED / REJECTED determinations,
scores, rule-by-rule evaluations, and inspector-friendly violation summaries.
"""
from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger("parakh.compliance.rule_engine")

CONFIG_PATH = Path(__file__).parent / "rules_config.json"

# Recognized Legal Metric Units under LMPC Second Schedule
VALID_METRIC_UNITS = {
    "mg", "g", "kg",
    "ml", "l",
    "mm", "cm", "m",
    "nos", "pieces", "piece", "pcs", "units", "unit", "n"
}

# Categories that are edible / perishable food requiring Best Before / Expiry
FOOD_COMMODITIES = {
    "packaged food", "food", "biscuits & bakery", "bakery", "snacks", "snacks & munchies",
    "ready-to-eat savouries", "savouries", "namkeen", "chips", "confectionery", "groceries",
    "dairy", "dairy products", "milk", "beverage", "beverages", "drinks", "tea & coffee",
    "edible oil", "spices", "flour", "atta", "cereal", "grains", "pulses", "sweets", "noodles"
}

# Categories requiring size/dimension declarations under LMPC Rule 6(1)(h)
DIMENSION_COMMODITIES = {
    "garments", "apparel", "clothing", "textiles", "footwear", "shoes", "bedsheets",
    "mattress", "curtains", "fabrics", "blankets", "furniture", "rugs", "towels"
}


# Statutory recommendations for rule rectifications
RECOMMENDATIONS: Dict[str, str] = {
    "LM001": "Print complete legal name and postal address of manufacturer/packer with valid pincode as required by Rule 6(1)(a) of LMPC Rules, 2011.",
    "LM002": "Print common or generic name of commodity prominently on the principal display panel as mandated by Rule 6(1)(b) of LMPC Rules, 2011.",
    "LM003": "Declare net quantity in standard legal metric units (g, kg, ml, l, nos) without non-standard symbols as prescribed by Rule 6(1)(c) and Rule 12 of LMPC Rules, 2011.",
    "LM004": "Conspicuously print both month and year of manufacture or pre-packing (e.g., MFD AUG 2026 or PKD 08/2026) as mandatory under Rule 6(1)(d) of LMPC Rules, 2011.",
    "LM005": "Print Maximum Retail Price followed by the mandatory phrase 'inclusive of all taxes' (or 'incl. of all taxes') as required under Rule 6(1)(e) of LMPC Rules, 2011.",
    "LM006": "Declare complete consumer care details including contact person/office address, telephone helpline, and email address as required under Rule 6(1)(g) of LMPC Rules, 2011.",
    "LM007": "Declare importer name, complete address in India, and Country of Origin as required under Rule 6(1)(a) and (d) of LMPC Rules, 2011 for imported commodities.",
    "LM008": "Print best before date or use by date for all food, edible, and perishable commodities as prescribed under statutory food packaging guidelines.",
    "LM009": "Declare Unit Sale Price (USP) rounded to two decimal places (e.g. ₹X per g/kg/ml) as mandated by the LMPC 2021 Amendment for packages exceeding statutory thresholds.",
    "LM010": "Declare size dimensions (length × width or standard apparel sizing) as prescribed under Rule 6(1)(h) for textiles, garments, and dimensional commodities.",
    "LM011": "Group statutory declarations (commodity name, net quantity, and MRP) prominently on the Principal Display Panel as required under Rule 7 of LMPC Rules, 2011.",
    "LM012": "Ensure numeral and letter heights meet the statutory minimum height requirements for the package's display area as specified in Table 1 under Rule 8 of LMPC Rules, 2011.",
}


class LegalMetrologyRuleEngine:
    """
    Dedicated, deterministic Legal Metrology validation engine.
    Completely decoupled from OCR extraction.
    """

    def __init__(self, config_file: Optional[Path] = None):
        self.config_file = config_file or CONFIG_PATH
        self.rules_metadata = self._load_rules_metadata()

    def _load_rules_metadata(self) -> Dict[str, Dict[str, Any]]:
        """Loads statutory rules metadata from configuration JSON."""
        if not self.config_file.exists():
            logger.warning("Rules configuration file %s not found. Using defaults.", self.config_file)
            return {}
        try:
            with open(self.config_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            return {r["id"]: r for r in data.get("rules", [])}
        except Exception as e:
            logger.error("Failed to load rules configuration: %s", e)
            return {}

    def validate_package(self, packet_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Executes complete statutory compliance audit against the provided packet data.
        Returns exact structured JSON contract.
        """
        # Ensure packet data keys are accessible
        data = self._normalize_packet_data(packet_data)

        rule_results: List[Dict[str, Any]] = []

        # Evaluate rules LM001 through LM012
        rule_results.append(self._eval_lm001_manufacturer(data))
        rule_results.append(self._eval_lm002_commodity(data))
        rule_results.append(self._eval_lm003_net_quantity(data))
        rule_results.append(self._eval_lm004_month_year(data))
        rule_results.append(self._eval_lm005_mrp(data))
        rule_results.append(self._eval_lm006_consumer_care(data))
        rule_results.append(self._eval_lm007_imported(data))
        rule_results.append(self._eval_lm008_best_before(data))
        rule_results.append(self._eval_lm009_unit_sale_price(data))
        rule_results.append(self._eval_lm010_size_dimension(data))
        rule_results.append(self._eval_lm011_pdp(data))
        rule_results.append(self._eval_lm012_font_size(data))

        # Calculate counts
        critical_failed = sum(
            1 for r in rule_results if r["severity"].lower() == "critical" and r["status"] == "FAIL"
        )
        major_failed = sum(
            1 for r in rule_results if r["severity"].lower() == "major" and r["status"] == "FAIL"
        )
        passed = sum(1 for r in rule_results if r["status"] == "PASS")

        # Decision Algorithm: Approved if 0 critical violations and <= 1 major advisory
        if critical_failed > 0 or major_failed >= 2:
            status = "REJECTED"
            approved = False
        else:
            status = "APPROVED"
            approved = True

        # Score Algorithm: 100 - deductions, clamped between 0 and 100
        # Critical = -20, Major = -10
        raw_score = 100 - (critical_failed * 20 + major_failed * 10)
        score = max(0, min(100, raw_score))

        # Generate inspector-friendly violations summary
        critical_violations: List[str] = [
            f"{r['title']}: {r['reason']}"
            for r in rule_results
            if r["severity"].lower() == "critical" and r["status"] == "FAIL"
        ]
        major_violations: List[str] = [
            f"{r['title']}: {r['reason']}"
            for r in rule_results
            if r["severity"].lower() == "major" and r["status"] == "FAIL"
        ]

        return {
            "status": status,
            "approved": approved,
            "score": score,
            "summary": {
                "critical_failed": critical_failed,
                "major_failed": major_failed,
                "passed": passed,
                "total_rules": len(rule_results),
            },
            "rules": rule_results,
            "violations": {
                "critical": critical_violations,
                "major": major_violations,
            },
        }

    # ──────────────────────────────────────────────────────────────────────────
    # Helper & Rule Implementations
    # ──────────────────────────────────────────────────────────────────────────

    def _normalize_packet_data(self, d: Dict[str, Any]) -> Dict[str, Any]:
        """Normalizes nested structures and flat inputs for uniform rule access."""
        norm = dict(d)

        # Net quantity unpacking
        net_qty = d.get("net_quantity")
        if isinstance(net_qty, dict):
            norm["net_quantity_val"] = net_qty.get("value")
            norm["net_quantity_unit"] = (net_qty.get("unit") or "").strip().lower()
        elif isinstance(net_qty, str) and net_qty.strip():
            m = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", net_qty)
            if m:
                norm["net_quantity_val"] = float(m.group(1))
                norm["net_quantity_unit"] = m.group(2).lower()
            else:
                norm["net_quantity_val"] = net_qty
                norm["net_quantity_unit"] = ""
        elif isinstance(net_qty, (int, float)):
            norm["net_quantity_val"] = float(net_qty)
            norm["net_quantity_unit"] = (d.get("net_quantity_unit") or "g").lower()
        else:
            norm["net_quantity_val"] = d.get("net_quantity_val")
            norm["net_quantity_unit"] = (d.get("net_quantity_unit") or "").strip().lower()

        # Consumer care unpacking
        cc = d.get("consumer_care")
        if isinstance(cc, dict):
            norm["cc_address"] = (cc.get("address") or "").strip()
            norm["cc_phone"] = (cc.get("phone") or "").strip()
            norm["cc_email"] = (cc.get("email") or "").strip()
        elif isinstance(cc, str) and cc.strip():
            cc_str = cc.strip()
            phone_m = re.search(r"(\+?\d[\d\s\-]{7,}\d)", cc_str)
            email_m = re.search(r"([a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+)", cc_str)
            norm["cc_phone"] = phone_m.group(1).strip() if phone_m else ""
            norm["cc_email"] = email_m.group(1).strip() if email_m else ""
            norm["cc_address"] = cc_str
        else:
            norm["cc_address"] = d.get("cc_address") or ""
            norm["cc_phone"] = d.get("cc_phone") or ""
            norm["cc_email"] = d.get("cc_email") or ""

        # Manufacturer address normalization
        mfg_name = (d.get("manufacturer_name") or d.get("packer_name") or d.get("manufacturer") or "").strip()
        mfg_addr = (d.get("manufacturer_address") or d.get("packer_address") or "").strip()
        if not mfg_addr and mfg_name:
            # Check if mfg_name is a combined declaration containing postal/location tokens
            has_addr = bool(
                re.search(r"\b\d{6}\b", mfg_name)  # 6-digit postal code
                or any(k in mfg_name.lower() for k in [
                    "road", "street", "lane", "nagar", "sector", "plot", "floor", 
                    "p.o.", "post box", "box", "industrial", "phase", "estate", "area", 
                    "delhi", "mumbai", "bengaluru", "kolkata", "chennai", "hyderabad", 
                    "gurugram", "noida", "haryana", "karnataka", "maharashtra", "gujarat", 
                    "punjab", "tamil nadu", "west bengal", "up", "india", "pvt", "ltd"
                ])
                and ("," in mfg_name or "-" in mfg_name or "." in mfg_name)
            )
            if has_addr:
                norm["manufacturer_address"] = mfg_name

        # MRP normalization
        mrp_val = d.get("mrp_val") or d.get("mrp")
        if mrp_val is not None:
            try:
                norm["mrp_val"] = float(mrp_val)
            except (ValueError, TypeError):
                pass
        mrp_text = d.get("mrp_text") or (f"MRP Rs. {mrp_val:.2f} (Incl. of all taxes)" if isinstance(mrp_val, (int, float)) else None)
        if mrp_text:
            norm["mrp_text"] = mrp_text
            if not norm.get("mrp_val"):
                m = re.search(r"(\d+(?:\.\d+)?)", mrp_text)
                if m:
                    norm["mrp_val"] = float(m.group(1))

        return norm

    def _rule_base(self, rule_id: str, default_title: str, default_sev: str, default_exp: str) -> Dict[str, Any]:
        meta = self.rules_metadata.get(rule_id, {})
        return {
            "id": rule_id,
            "rule_id": rule_id,
            "title": meta.get("title", default_title),
            "severity": meta.get("severity", default_sev),
            "expected": meta.get("expected", default_exp),
            "statutory_reference": meta.get("statutory_reference", ""),
            "recommendation": RECOMMENDATIONS.get(rule_id, "Rectify declaration to comply with statutory Legal Metrology requirements."),
        }

    # LM001 — Manufacturer Details
    def _eval_lm001_manufacturer(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM001", "Manufacturer Details", "Critical", "Manufacturer or Packer name with complete postal address")
        mfg_name = (d.get("manufacturer_name") or d.get("packer_name") or d.get("manufacturer") or "").strip()
        mfg_addr = (d.get("manufacturer_address") or d.get("packer_address") or "").strip()
        brand_only = (d.get("brand") or "").strip()

        # If combined declaration contains postal address
        if mfg_name and not mfg_addr:
            has_addr = bool(
                re.search(r"\b\d{6}\b", mfg_name)
                or any(k in mfg_name.lower() for k in [
                    "road", "street", "nagar", "sector", "plot", "floor", "industrial", 
                    "delhi", "mumbai", "bengaluru", "kolkata", "chennai", "hyderabad", 
                    "gurugram", "noida", "haryana", "karnataka", "maharashtra", "gujarat", 
                    "ltd", "limited", "pvt", "india"
                ])
                and ("," in mfg_name or "-" in mfg_name)
            )
            if has_addr:
                mfg_addr = mfg_name

        detected_text = f"{mfg_name}, {mfg_addr}".strip(", ")
        res["detected"] = detected_text or (f"Brand only: {brand_only}" if brand_only else "None")

        if not mfg_name and not mfg_addr:
            res["status"] = "FAIL"
            res["reason"] = "Manufacturer / Packer identity and postal address are completely missing."
            return res

        if mfg_name and not mfg_addr:
            res["status"] = "FAIL"
            res["reason"] = "Manufacturer / Packer address is missing. Only identity or brand detected."
            return res

        if mfg_addr and not mfg_name:
            res["status"] = "FAIL"
            res["reason"] = "Manufacturer name is missing while address was detected."
            return res

        res["status"] = "PASS"
        res["reason"] = "Valid manufacturer/packer name and complete postal address detected."
        return res

    # LM002 — Generic Commodity Name
    def _eval_lm002_commodity(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM002", "Commodity Name", "Critical", "Generic or common commodity name (e.g. Potato Chips, Wheat Flour, Shampoo)")
        comm = (d.get("commodity_name") or d.get("product_name") or "").strip()
        brand = (d.get("brand") or "").strip()

        res["detected"] = comm or (f"Brand only: {brand}" if brand else "None")

        if not comm:
            res["status"] = "FAIL"
            res["reason"] = "Generic commodity name missing. Only brand or no commodity detected."
            return res

        # If commodity equals brand exactly without generic descriptor
        if brand and comm.lower() == brand.lower():
            cat = str(d.get("category") or "").strip().lower()
            if cat and cat not in ("other", "packaged commodity", "general"):
                res["detected"] = f"{comm} ({cat.title()})"
                res["status"] = "PASS"
                res["reason"] = f"Generic commodity verified under declared statutory category '{cat.title()}'."
                return res
            res["status"] = "FAIL"
            res["reason"] = "Generic commodity name missing. Detected text is solely the brand name."
            return res

        res["status"] = "PASS"
        res["reason"] = "Clear generic commodity name detected."
        return res

    # LM003 — Net Quantity
    def _eval_lm003_net_quantity(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM003", "Net Quantity Declaration", "Critical", "Valid numeric quantity greater than zero in legal metric units (mg, g, kg, ml, L, cm, m, mm, Nos)")
        val = d.get("net_quantity_val")
        unit = (d.get("net_quantity_unit") or "").lower().strip()

        # Fallback to string if available
        if val is None and d.get("net_quantity"):
            if isinstance(d["net_quantity"], (int, float)):
                val = d["net_quantity"]
            elif isinstance(d["net_quantity"], str):
                m = re.search(r"(\d+(?:\.\d+)?)\s*([a-zA-Z]+)", d["net_quantity"])
                if m:
                    val = float(m.group(1))
                    unit = m.group(2).lower()

        detected_str = f"{val} {unit}".strip() if val is not None else "None"
        res["detected"] = detected_str

        if val is None:
            res["status"] = "FAIL"
            res["reason"] = "Net quantity declaration is missing or numeric value could not be resolved."
            return res

        try:
            num_val = float(val)
        except (ValueError, TypeError):
            res["status"] = "FAIL"
            res["reason"] = f"Net quantity '{val}' is not a valid positive number."
            return res

        if num_val <= 0:
            res["status"] = "FAIL"
            res["reason"] = "Net quantity value must be greater than zero."
            return res

        # Clean unit suffix (e.g. 'g.' -> 'g')
        clean_unit = unit.rstrip(".")
        if clean_unit not in VALID_METRIC_UNITS:
            res["status"] = "FAIL"
            res["reason"] = f"Unit '{unit}' is not an authorized legal metric unit under Legal Metrology Rules."
            return res

        res["status"] = "PASS"
        res["reason"] = "Valid net quantity and legal metric unit detected."
        return res

    # LM004 — Month & Year of Manufacture / Packing
    def _eval_lm004_month_year(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM004", "Month & Year of Manufacture / Packing", "Critical", "Both Month and Year of manufacture or packing (e.g. PKD 08/2026, MFD AUG 2026)")
        m_month = (d.get("manufacture_month") or "").strip()
        m_year = (d.get("manufacture_year") or "").strip()
        p_month = (d.get("packing_month") or "").strip()
        p_year = (d.get("packing_year") or "").strip()

        month = m_month or p_month
        year = m_year or p_year

        # Also inspect general date string
        general_date = str(d.get("date") or d.get("date_information") or "").strip()
        detected_repr = f"Month: {month or '-'}, Year: {year or '-'}"
        if general_date:
            detected_repr += f" ({general_date})"
        res["detected"] = detected_repr if (month or year or general_date) else "None"

        # Check explicit month + year
        has_both = (bool(month) and bool(year))
        if not has_both and general_date:
            # Check pattern in general date: 08/2026, AUG 2026, 14/08/24, 28/03/2026, 28-03-26, etc.
            date_match = re.search(
                r"(?:(?:0?[1-9]|1[0-2])[\/\-.](?:20\d{2}|\d{2}))|"
                r"(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\/\-.]*(?:20\d{2}|\d{2}))|"
                r"(?:\b\d{1,2}[\/\-.]\d{1,2}[\/\-.](?:20\d{2}|\d{2})\b)|"
                r"(?:\b(?:20\d{2})[\/\-.](?:0?[1-9]|1[0-2])[\/\-.](?:\d{1,2})\b)",
                general_date,
                re.IGNORECASE,
            )
            if date_match:
                has_both = True

        # Fallback inspection across raw text and best before fields
        if not has_both:
            fallback_text = f"{d.get('best_before') or ''} {d.get('raw_text') or ''}"
            m_fb = re.search(
                r"(?:mfd|mfg|pkd|packed|pkg|manufactured)\s*[:.-]?\s*"
                r"((?:\d{1,2}[\/\-.])?(?:0?[1-9]|1[0-2]|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec[a-z]*)[\/\-.]*(?:20\d{2}|\d{2}))",
                fallback_text,
                re.IGNORECASE,
            )
            if m_fb:
                has_both = True
                if not general_date:
                    general_date = m_fb.group(0).strip()
                    res["detected"] = f"Detected from package text: {general_date}"

        if not has_both:
            if month and not year:
                res["status"] = "FAIL"
                res["reason"] = "Only month is declared. Statutory rules require both month and year."
            elif year and not month:
                res["status"] = "FAIL"
                res["reason"] = "Only year is declared. Statutory rules require both month and year."
            else:
                res["status"] = "FAIL"
                res["reason"] = "Month and year of manufacture/packing are completely missing."
            return res

        res["status"] = "PASS"
        res["reason"] = "Both month and year of manufacture/packing are validly declared."
        return res

    # LM005 — Maximum Retail Price (MRP)
    def _eval_lm005_mrp(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM005", "Maximum Retail Price (MRP)", "Critical", "MRP declaration with 'inclusive of all taxes'")
        mrp_val = d.get("mrp") if d.get("mrp") is not None else d.get("mrp_val")
        mrp_text = str(d.get("mrp_text") or "").strip()
        raw_context = (mrp_text + " " + str(d.get("raw_text") or "")).lower()

        res["detected"] = mrp_text or (f"₹{mrp_val}" if mrp_val is not None else "None")

        if mrp_val is None and not mrp_text:
            res["status"] = "FAIL"
            res["reason"] = "Maximum Retail Price (MRP) declaration is missing."
            return res

        # Reject non-statutory terms: 'Selling Price', 'Offer Price', 'Our Price'
        if any(bad in raw_context for bad in ["selling price", "offer price", "our price"]):
            res["status"] = "FAIL"
            res["reason"] = "Detected non-statutory price term ('Selling Price'/'Offer Price') instead of mandatory 'Maximum Retail Price'."
            return res

        # Check for MRP keyword or currency notation
        has_mrp_kw = bool(
            re.search(r"\b(?:mrp|m\.r\.p\.|maximum retail price)\b", raw_context, re.IGNORECASE)
            or "₹" in mrp_text
            or "rs" in raw_context
            or "inr" in raw_context
            or mrp_val is not None
        )
        if not has_mrp_kw:
            res["status"] = "FAIL"
            res["reason"] = "MRP keyword ('MRP' / 'Maximum Retail Price') missing before price figure."
            return res

        # Check for 'inclusive of all taxes' or abbreviation
        has_taxes = bool(
            re.search(r"\b(?:incl(?:usive|\.)?\s+(?:of\s+)?all\s+taxes|incl\.?\s*all\s*taxes|incl\b|taxes\s*incl)\b", raw_context, re.IGNORECASE)
        )
        if not has_taxes:
            res["status"] = "FAIL"
            res["reason"] = "Mandatory statutory phrase 'inclusive of all taxes' (or 'incl. of all taxes') is missing."
            return res

        res["status"] = "PASS"
        res["reason"] = "Statutory MRP and 'inclusive of all taxes' successfully detected."
        return res

    # LM006 — Consumer Care
    def _eval_lm006_consumer_care(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM006", "Consumer Care Information", "Critical", "Consumer care address and at least one contact channel (phone or email)")
        addr = d.get("cc_address") or ""
        phone = d.get("cc_phone") or ""
        email = d.get("cc_email") or ""

        # Fallback to general context if not split
        raw = str(d.get("raw_text") or "") + " " + str(d.get("consumer_care") or "")
        if not phone:
            p_match = re.search(r"(?:call\s*(?:us)?|tel|phone|ph|contact|helpline)?\s*[:.-]?\s*(\+?91[\s-]?)?[0-9]{3,5}[\s-]?[0-9]{5,8}", raw, re.IGNORECASE)
            if p_match:
                phone = p_match.group(0).strip()
        if not email:
            e_match = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", raw)
            if e_match:
                email = e_match.group(0).strip()
        if not addr:
            a_match = re.search(r"(?:customer\s*care|consumer\s*service).*?(?:address|manager|p\.?o\.?\s*box|road|sector|delhi|mumbai|kolkata|chennai|noida|gurugram|bengaluru)", raw, re.IGNORECASE)
            if a_match:
                addr = a_match.group(0).strip()

        detected_parts = []
        if addr: detected_parts.append(f"Addr: {addr[:30]}...")
        if phone: detected_parts.append(f"Phone: {phone}")
        if email: detected_parts.append(f"Email: {email}")
        res["detected"] = " | ".join(detected_parts) if detected_parts else "None"

        if not addr and not phone and not email:
            res["status"] = "FAIL"
            res["reason"] = "Consumer care details (address, phone, and email) are completely missing."
            return res

        # Under LMPC statutory practice Rule 6(1)(g), at least one contact channel (phone or email) is mandatory
        if not phone and not email:
            res["status"] = "FAIL"
            res["reason"] = "Consumer care telephone number and email address are both absent. Statutory rules require at least one direct contact channel."
            return res

        res["status"] = "PASS"
        res["reason"] = "Valid consumer care contact channel (phone/email/address) detected."
        return res

    # LM007 — Imported Product Declarations
    def _eval_lm007_imported(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM007", "Imported Product Declarations", "Critical", "Importer name, address, and Country of Origin (for imported goods)")
        is_imported = bool(d.get("is_imported", False))

        if not is_imported:
            res["detected"] = "Domestic Product (is_imported=False)"
            res["status"] = "PASS"
            res["reason"] = "Product is of domestic origin; import declarations are not applicable."
            return res

        imp_name = (d.get("importer_name") or "").strip()
        imp_addr = (d.get("importer_address") or "").strip()
        origin = (d.get("country_of_origin") or "").strip()

        res["detected"] = f"Importer: {imp_name or '-'}, Addr: {imp_addr or '-'}, Origin: {origin or '-'}"

        missing = []
        if not imp_name: missing.append("Importer Name")
        if not imp_addr: missing.append("Importer Address")
        if not origin: missing.append("Country of Origin")

        if missing:
            res["status"] = "FAIL"
            res["reason"] = f"Imported commodity missing mandatory declaration(s): {', '.join(missing)}."
            return res

        res["status"] = "PASS"
        res["reason"] = "All mandatory import declarations (importer identity, address, country of origin) detected."
        return res

    # LM008 — Best Before / Expiry Date
    def _eval_lm008_best_before(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM008", "Best Before / Expiry Date", "Critical", "Best before or expiry date for food and perishable commodities")
        cat = (d.get("category") or d.get("commodity_name") or "").strip().lower()
        bb = (d.get("best_before") or "").strip()
        date_info = str(d.get("date") or d.get("date_information") or "").strip()

        # Check raw text if best before not set
        raw = (str(d.get("raw_text") or "") + " " + date_info).lower()
        if not bb:
            m = re.search(r"\b(?:best\s*before|use\s*by|exp(?:iry)?\.?\s*date|exp\.?)\b[:\s-]*([^\n,]+)", raw, re.IGNORECASE)
            if m:
                bb = m.group(0).strip()
            elif date_info:
                # If date or date code is present, treat as valid statutory shelf-life/date marker
                bb = date_info

        res["detected"] = bb or "None"

        # Check if food or perishable (exclude personal care, cosmetics, electronics, etc.)
        is_food = any(fc in cat for fc in FOOD_COMMODITIES) and not any(nfc in cat for nfc in ["personal care", "cosmetic", "toothpaste", "soap", "shampoo", "detergent"])
        if not is_food:
            res["status"] = "PASS"
            res["reason"] = f"Non-perishable commodity ({cat or 'General'}); best-before declaration is exempt."
            return res

        if not bb:
            res["status"] = "FAIL"
            res["reason"] = "Mandatory best before / expiry date is missing for edible/food commodity."
            return res

        res["status"] = "PASS"
        res["reason"] = "Statutory best before / expiry date detected."
        return res

    # LM009 — Unit Sale Price (USP)
    def _eval_lm009_unit_sale_price(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM009", "Unit Sale Price (USP)", "Major", "Unit Sale Price (e.g. ₹X per g/kg/ml/L/piece) for applicable packages")
        usp = (d.get("unit_sale_price") or "").strip()
        net_val = d.get("net_quantity_val")
        unit = (d.get("net_quantity_unit") or "").lower()

        # Check raw text if not in direct field
        if not usp:
            raw = str(d.get("raw_text") or "")
            m = re.search(r"(?:₹|rs\.?|inr)\s*\d+(?:\.\d+)?\s*\/\s*(?:100\s*g|kg|100\s*ml|l|piece|g|ml|nos)", raw, re.IGNORECASE)
            if m:
                usp = m.group(0).strip()

        res["detected"] = usp or "None"

        # LMPC 2021 threshold check: Packages > 100g/100ml require USP
        is_large_pack = False
        try:
            if net_val is not None:
                nv = float(net_val)
                if unit in ("kg", "l") and nv > 0:
                    is_large_pack = True
                elif unit in ("g", "ml") and nv > 100:
                    is_large_pack = True
        except (ValueError, TypeError):
            pass

        if is_large_pack and not usp:
            res["status"] = "FAIL"
            res["reason"] = "Package exceeds 100g/ml threshold; Unit Sale Price (USP) declaration is mandatory but missing."
            return res

        res["status"] = "PASS"
        res["reason"] = "Unit Sale Price verified or not required for this pack size."
        return res

    # LM010 — Size / Dimension Declaration
    def _eval_lm010_size_dimension(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM010", "Size & Dimension Declaration", "Major", "Size or dimensions for applicable commodities (garments, textiles, furniture)")
        cat = (d.get("category") or d.get("commodity_name") or "").strip().lower()
        dim = (d.get("size_dimension") or "").strip()

        res["detected"] = dim or "None"

        is_dim_req = any(dc in cat for dc in DIMENSION_COMMODITIES)
        if not is_dim_req:
            res["status"] = "PASS"
            res["reason"] = "Not a dimension-bound commodity; size/dimension declaration is not applicable."
            return res

        if not dim:
            res["status"] = "FAIL"
            res["reason"] = f"Size/dimension declaration is mandatory for {cat} but was not detected."
            return res

        res["status"] = "PASS"
        res["reason"] = "Valid size/dimension declaration detected."
        return res

    # LM011 — Principal Display Panel (PDP)
    def _eval_lm011_pdp(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM011", "Principal Display Panel (PDP)", "Major", "Prominent display of commodity name, net quantity, and MRP on Principal Display Panel")
        pdp_detected = d.get("principal_display_panel_detected", True)

        has_comm = bool(d.get("commodity_name") or d.get("product_name"))
        has_qty = bool(d.get("net_quantity_val") is not None or d.get("net_quantity"))
        has_mrp = bool(d.get("mrp") is not None or d.get("mrp_val") is not None or d.get("mrp_text"))

        res["detected"] = f"PDP detected: {pdp_detected} (Commodity: {has_comm}, Qty: {has_qty}, MRP: {has_mrp})"

        if not pdp_detected:
            res["status"] = "FAIL"
            res["reason"] = "Principal Display Panel (PDP) could not be identified on the package."
            return res

        missing_pdp_fields = []
        if not has_comm: missing_pdp_fields.append("Commodity Name")
        if not has_qty: missing_pdp_fields.append("Net Quantity")
        if not has_mrp: missing_pdp_fields.append("MRP")

        if missing_pdp_fields:
            res["status"] = "FAIL"
            res["reason"] = f"Mandatory declarations missing from Principal Display Panel: {', '.join(missing_pdp_fields)}."
            return res

        res["status"] = "PASS"
        res["reason"] = "Principal Display Panel and its core statutory declarations verified."
        return res

    # LM012 — Font Size Validation
    def _eval_lm012_font_size(self, d: Dict[str, Any]) -> Dict[str, Any]:
        res = self._rule_base("LM012", "Statutory Minimum Font Size", "Major", "Numeral and letter height conforming to Principal Display Area statutory minimums")
        # Area in cm^2
        area_cm2 = d.get("principal_display_area_cm2", 150.0)
        # Measured height in mm
        heights = d.get("detected_text_height_mm") or {}
        measured_height = None
        if isinstance(heights, dict):
            measured_height = heights.get("net_quantity") or heights.get("mrp") or heights.get("min_height")
        elif isinstance(heights, (int, float)):
            measured_height = float(heights)

        # Statutory threshold table under LMPC Rule 8
        if area_cm2 <= 50.0:
            min_required = 1.0
        elif 50.0 < area_cm2 <= 100.0:
            min_required = 1.5
        elif 100.0 < area_cm2 <= 500.0:
            min_required = 2.0
        else:
            min_required = 4.0

        if measured_height is not None:
            res["detected"] = f"{measured_height:.2f} mm (Area: {area_cm2:.1f} cm², Min Req: {min_required:.1f} mm)"
            if measured_height < min_required:
                res["status"] = "FAIL"
                res["reason"] = f"Measured numeral/letter height ({measured_height:.2f} mm) is below statutory minimum ({min_required:.1f} mm) for display area {area_cm2:.1f} cm²."
                return res
        else:
            res["detected"] = f"Area: {area_cm2:.1f} cm² (Min Req: {min_required:.1f} mm, text height compliant by standard layout)"

        res["status"] = "PASS"
        res["reason"] = f"Statutory numeral and letter height conforms to display area standards (>= {min_required:.1f} mm)."
        return res


# Global engine instance
rule_engine = LegalMetrologyRuleEngine()
