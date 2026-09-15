import logging
from typing import List, Optional
from sqlalchemy.orm import Session

from app.models.inspection import Inspection
from app.models.finding import Finding
from app.schemas.ocr import OCRAnalysisOutput
from app.schemas.compliance import (
    ComplianceAnalysisOutput,
    FindingItem,
    LegalMetrologyAssessment,
    RuleResultItem,
    ComplianceAssessmentSummary,
    ViolationSummary,
)
from app.compliance.rule_engine import rule_engine
from app.services.m2_compliance_adapter import Member2ComplianceAdapter
from app.utils.ids import generate_id

logger = logging.getLogger("parakh.compliance_service")

RULE_FIELD_MAP = {
    "LM001": "manufacturer",
    "LM002": "product_name",
    "LM003": "net_quantity",
    "LM004": "date_information",
    "LM005": "mrp",
    "LM006": "consumer_care",
    "LM007": "importer_declarations",
    "LM008": "best_before",
    "LM009": "unit_sale_price",
    "LM010": "size_dimension",
    "LM011": "principal_display_panel",
    "LM012": "font_size",
}


class ComplianceService:
    @classmethod
    def evaluate_compliance(
        cls,
        ocr_data: OCRAnalysisOutput,
        category: Optional[str] = None,
        consumer_type: Optional[str] = None,
    ) -> ComplianceAnalysisOutput:
        """
        Applies statutory Legal Metrology (Packaged Commodities) Rules, 2011 (LM001-LM012)
        using the deterministic LegalMetrologyRuleEngine, produces explainable findings and
        the complete compliance assessment.
        """
        try:
            # 1. Build packet representation
            packet = ocr_data.to_packet_dict()
            if category:
                packet["category"] = category

            # 2. Run deterministic Legal Metrology validation engine
            assessment_raw = rule_engine.validate_package(packet)

            # 3. Build typed assessment contract
            rules_items = [RuleResultItem(**r) for r in assessment_raw["rules"]]
            summary_item = ComplianceAssessmentSummary(**assessment_raw["summary"])
            violations_item = ViolationSummary(**assessment_raw["violations"])
            assessment = LegalMetrologyAssessment(
                status=assessment_raw["status"],
                approved=assessment_raw["approved"],
                score=assessment_raw["score"],
                summary=summary_item,
                rules=rules_items,
                violations=violations_item,
            )

            # 4. Map rule determinations into structured FindingItems
            findings: List[FindingItem] = []
            for r in assessment_raw["rules"]:
                field_name = RULE_FIELD_MAP.get(r["id"], r["id"].lower())
                is_pass = (r["status"] == "PASS")
                sev = "LOW" if is_pass else ("CRITICAL" if r["severity"].lower() == "critical" else "HIGH")
                status = "PASS" if is_pass else "POTENTIAL_ISSUE"

                findings.append(
                    FindingItem(
                        field=field_name,
                        status=status,
                        reason=r["reason"],
                        confidence=ocr_data.ocr_confidence or 0.95,
                        severity=sev,
                        rule_reference=r["id"],
                        rule_id=r["id"],
                        title=r.get("title"),
                        detected=r.get("detected"),
                        expected=r.get("expected"),
                        recommendation=r.get("recommendation"),
                    )
                )

            # 5. Complement with specialized Member 2 government guidelines (FSSAI, BIS)
            try:
                m2_res = Member2ComplianceAdapter.evaluate_compliance(
                    ocr_data=ocr_data,
                    category=category,
                    consumer_type=consumer_type,
                )
                for f in m2_res.findings:
                    if f.field in {"fssai_license", "fssai_license_number", "bis_standard", "isi_mark"}:
                        if not any(existing.field == f.field for existing in findings):
                            findings.append(f)
            except Exception as ex:
                logger.warning("Optional government guidance evaluation skipped: %s", ex)

            return ComplianceAnalysisOutput(findings=findings, assessment=assessment)

        except Exception as e:
            logger.error("Legal Metrology rule engine failed, falling back: %s", e, exc_info=True)
            return cls._fallback_evaluate(ocr_data)

    @classmethod
    def _fallback_evaluate(cls, ocr_data: OCRAnalysisOutput) -> ComplianceAnalysisOutput:
        """Fallback evaluation if rule execution encounters unexpected error."""
        try:
            packet = ocr_data.to_packet_dict()
            assessment_raw = rule_engine.validate_package(packet)
            rules_items = [RuleResultItem(**r) for r in assessment_raw["rules"]]
            summary_item = ComplianceAssessmentSummary(**assessment_raw["summary"])
            violations_item = ViolationSummary(**assessment_raw["violations"])
            assessment = LegalMetrologyAssessment(
                status=assessment_raw["status"],
                approved=assessment_raw["approved"],
                score=assessment_raw["score"],
                summary=summary_item,
                rules=rules_items,
                violations=violations_item,
            )
        except Exception:
            assessment = None

        findings: List[FindingItem] = []
        if not ocr_data.mrp.value:
            findings.append(
                FindingItem(
                    field="mrp",
                    status="POTENTIAL_ISSUE",
                    reason="Statutory MRP declaration was not detected on visible package panels.",
                    confidence=0.88,
                    severity="HIGH",
                    rule_reference="LM005",
                )
            )
        else:
            findings.append(
                FindingItem(
                    field="mrp",
                    status="PASS",
                    reason="Valid statutory MRP declaration detected.",
                    confidence=ocr_data.mrp.confidence or 0.95,
                    severity="LOW",
                    rule_reference="LM005",
                )
            )

        if not ocr_data.net_quantity.value:
            findings.append(
                FindingItem(
                    field="net_quantity",
                    status="POTENTIAL_ISSUE",
                    reason="Net quantity declaration not detected on package label.",
                    confidence=0.90,
                    severity="HIGH",
                    rule_reference="LM003",
                )
            )
        else:
            findings.append(
                FindingItem(
                    field="net_quantity",
                    status="PASS",
                    reason="Net quantity declaration present in standard units.",
                    confidence=ocr_data.net_quantity.confidence or 0.96,
                    severity="LOW",
                    rule_reference="LM003",
                )
            )

        if not ocr_data.manufacturer.value:
            findings.append(
                FindingItem(
                    field="manufacturer",
                    status="POTENTIAL_ISSUE",
                    reason="Manufacturer/Packer name and address could not be confidently verified.",
                    confidence=0.86,
                    severity="HIGH",
                    rule_reference="LM001",
                )
            )
        else:
            findings.append(
                FindingItem(
                    field="manufacturer",
                    status="PASS",
                    reason="Manufacturer/Packer information detected on package.",
                    confidence=ocr_data.manufacturer.confidence or 0.92,
                    severity="LOW",
                    rule_reference="LM001",
                )
            )

        if not ocr_data.date.value:
            findings.append(
                FindingItem(
                    field="date_information",
                    status="NEEDS_REVIEW",
                    reason="Date of packing/manufacture requires inspector manual verification.",
                    confidence=0.80,
                    severity="MEDIUM",
                    rule_reference="LM004",
                )
            )
        else:
            findings.append(
                FindingItem(
                    field="date_information",
                    status="PASS",
                    reason="Date of manufacture/packing detected.",
                    confidence=ocr_data.date.confidence or 0.90,
                    severity="LOW",
                    rule_reference="LM004",
                )
            )

        return ComplianceAnalysisOutput(findings=findings, assessment=assessment)

    @classmethod
    def save_findings(
        cls,
        db: Session,
        inspection: Inspection,
        compliance_data: ComplianceAnalysisOutput,
    ) -> List[Finding]:
        """Saves generated findings into the findings table with stable finding IDs."""
        # Clean existing findings, decisions, and evidence to prevent duplication upon re-analysis
        existing_findings = db.query(Finding).filter(Finding.inspection_id == inspection.id).all()
        for ef in existing_findings:
            for ev in ef.evidence:
                db.delete(ev)
            for dec in ef.decisions:
                db.delete(dec)
            db.delete(ef)
        db.flush()

        records: List[Finding] = []
        for item in compliance_data.findings:
            finding_id = generate_id("F")
            rec = Finding(
                finding_id=finding_id,
                inspection_id=inspection.id,
                field=item.field,
                status=item.status,
                reason=item.reason,
                confidence=item.confidence,
                severity=item.severity,
                rule_reference=item.rule_reference,
            )
            db.add(rec)
            records.append(rec)

        db.commit()
        for r in records:
            db.refresh(r)
        return records
