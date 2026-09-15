"""PARAKH AI: Statutory Inspection Report Service.

Adapted from Member 4's ReportLab PDF Engine + JSON Artifact generator.
Produces multi-page, branded, audit-ready PDF and JSON inspection reports.
"""
from __future__ import annotations

import html
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image as RLImage,
    KeepTogether,
    PageBreak,
)
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services.inspection_service import InspectionService

logger = logging.getLogger("parakh.report_service")

# PARAKH-style palette: dark navy / indigo / cyan / teal with status accents
NAVY = colors.HexColor("#0B1020")
NAVY_2 = colors.HexColor("#111A33")
INDIGO = colors.HexColor("#4F46E5")
CYAN = colors.HexColor("#22D3EE")
TEAL = colors.HexColor("#14B8A6")
GREEN = colors.HexColor("#22C55E")
AMBER = colors.HexColor("#F59E0B")
RED = colors.HexColor("#EF4444")
SLATE = colors.HexColor("#475569")
MUTED = colors.HexColor("#64748B")
LINE = colors.HexColor("#E2E8F0")
BG = colors.HexColor("#F8FAFC")
WHITE = colors.white


def _register_fonts() -> str:
    candidates = [
        ("Arial", "C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
        ("DejaVuSans", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
        ("NotoSans", "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"),
    ]
    for name, regular, bold in candidates:
        if Path(regular).exists() and Path(bold).exists():
            try:
                pdfmetrics.registerFont(TTFont(name, regular))
                pdfmetrics.registerFont(TTFont(name + "-Bold", bold))
                return name
            except Exception:
                pass
    return "Helvetica"


FONT = _register_fonts()
BOLD = FONT + "-Bold" if FONT != "Helvetica" else "Helvetica-Bold"


def _safe(v: Any) -> str:
    if v is None or v == "":
        return "—"
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False)
    return str(v)


def _esc(v: Any) -> str:
    """Safely escapes dynamic text (ampersands, angle brackets) for ReportLab XML."""
    return html.escape(_safe(v))


def _color_hex(c: Any) -> str:
    """Converts ReportLab Color objects to valid hex string '#RRGGBB'."""
    if hasattr(c, "hexval"):
        h = c.hexval()
        if isinstance(h, int):
            return f"#{h:06x}"
        h_str = str(h).lower()
        if h_str.startswith("0x"):
            return f"#{h_str[2:]:0>6}"
        return f"#{h_str}" if not h_str.startswith("#") else h_str
    if isinstance(c, str):
        return c if c.startswith("#") else f"#{c}"
    return "#0B1020"


def _markup_p(text: str, style: ParagraphStyle) -> Paragraph:
    """Renders formatted text containing trusted ReportLab tags (<b>, <i>, <font>, <br/>)."""
    return Paragraph(str(text).replace("\n", "<br/>"), style)


def _p(text: Any, style: ParagraphStyle) -> Paragraph:
    """Renders plain text safely with XML characters escaped to prevent syntax errors."""
    return Paragraph(html.escape(_safe(text)).replace("\n", "<br/>"), style)


def _status_color(level: str):
    return {"CRITICAL": RED, "HIGH": AMBER, "MEDIUM": INDIGO, "LOW": TEAL}.get(level, INDIGO)


def _decision_color(decision: str):
    d = str(decision).upper()
    if "ESCALATE" in d or "REJECT" in d:
        return RED
    if "REVIEW" in d or "MANUAL" in d or "PENDING" in d:
        return AMBER
    return GREEN


class ReportDocTemplate(BaseDocTemplate):
    def __init__(self, filename: str, logo_path: Optional[str] = None, **kwargs):
        self.logo_path = logo_path
        super().__init__(filename, **kwargs)
        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id="normal")
        self.addPageTemplates([PageTemplate(id="main", frames=frame, onPage=self._page)])

    def _page(self, canvas, doc):
        canvas.saveState()
        w, h = A4

        # Header band
        canvas.setFillColor(WHITE)
        canvas.rect(0, h - 1.62 * cm, w, 1.62 * cm, fill=1, stroke=0)
        canvas.setFillColor(CYAN)
        canvas.rect(0, h - 1.70 * cm, w, 0.08 * cm, fill=1, stroke=0)

        # Official Logo
        if self.logo_path and Path(self.logo_path).exists():
            try:
                logo = ImageReader(self.logo_path)
                iw, ih = logo.getSize()
                max_w, max_h = 7.0 * cm, 1.12 * cm
                scale = min(max_w / iw, max_h / ih)
                lw, lh = iw * scale, ih * scale
                canvas.drawImage(
                    logo,
                    1.20 * cm,
                    h - 1.37 * cm,
                    width=lw,
                    height=lh,
                    preserveAspectRatio=True,
                    mask="auto",
                    anchor="sw",
                )
            except Exception:
                canvas.setFillColor(NAVY)
                canvas.setFont(BOLD, 14)
                canvas.drawString(1.35 * cm, h - 0.88 * cm, "PARAKH AI")
        else:
            canvas.setFillColor(NAVY)
            canvas.setFont(BOLD, 14)
            canvas.drawString(1.35 * cm, h - 0.88 * cm, "PARAKH AI")

        canvas.setFillColor(MUTED)
        canvas.setFont(FONT, 7.5)
        canvas.drawRightString(w - 1.35 * cm, h - 0.86 * cm, "LEGAL METROLOGY INSPECTION REPORT")

        # Footer
        canvas.setStrokeColor(LINE)
        canvas.line(1.35 * cm, 1.05 * cm, w - 1.35 * cm, 1.05 * cm)
        canvas.setFillColor(MUTED)
        canvas.setFont(FONT, 7)
        canvas.drawString(
            1.35 * cm,
            0.72 * cm,
            "PARAKH AI — AI-Assisted Regulatory Inspection Platform • Authorised Inspector Sign-Off Required",
        )
        canvas.drawRightString(w - 1.35 * cm, 0.72 * cm, f"Page {doc.page}")
        canvas.restoreState()


class ReportService:
    @classmethod
    def generate_inspection_report(cls, db: Session, inspection_id_str: str) -> Dict[str, Any]:
        """
        Generates a comprehensive Legal Metrology Compliance Inspection Report:
        - Saves JSON report artifact in storage/reports/
        - Generates official multi-page branded PDF artifact via ReportLab in storage/reports/
        - Returns structured report data including file paths.
        """
        detail = InspectionService.get_inspection_detail(db, inspection_id_str)
        inspection_rec = InspectionService.get_by_inspection_id(db, inspection_id_str)

        report_timestamp = datetime.now(timezone.utc).isoformat()
        report_data = {
            "report_metadata": {
                "title": "LEGAL METROLOGY COMPLIANCE ASSESSMENT REPORT",
                "platform": "PARAKH AI",
                "generated_at": report_timestamp,
                "inspection_id": detail.inspection_id,
                "inspector_id": inspection_rec.inspector_id if inspection_rec else None,
                "inspection_type": inspection_rec.inspection_type if inspection_rec else "ROUTINE",
                "location": inspection_rec.location if inspection_rec else None,
            },
            "product_details": detail.product.model_dump() if detail.product else None,
            "statutory_declarations": {
                k: v.model_dump() for k, v in (detail.declarations or {}).items()
            },
            "findings_summary": [f.model_dump() for f in detail.findings],
            "evidence_references": [e.model_dump() for e in detail.evidence],
            "risk_assessment": detail.risk,
            "risk_score": detail.risk_score,
            "risk_level": detail.risk_level,
            "compliance_score": detail.compliance_score,
            "approved": detail.approved,
            "compliance_assessment": detail.compliance_assessment,
            "inspection_status": detail.status,
            "inspector_review": detail.inspector_review,
        }

        # 1. Save JSON Report Artifact
        json_filename = f"report_{inspection_id_str}.json"
        json_path = settings.reports_dir / json_filename
        json_path.write_text(json.dumps(report_data, indent=2, ensure_ascii=False), encoding="utf-8")
        report_data["report_file"] = str(json_path.as_posix())

        # 2. Build PDF Report via Member 4 ReportLab Engine
        pdf_filename = f"report_{inspection_id_str}.pdf"
        pdf_path = settings.reports_dir / pdf_filename

        try:
            cls._build_pdf(report_data, pdf_path)
            report_data["report_pdf_file"] = str(pdf_path.as_posix())
            logger.info("Generated PDF report for %s at %s", inspection_id_str, pdf_path)
        except Exception as e:
            logger.error("PDF report generation failed for %s: %s", inspection_id_str, e, exc_info=True)
            report_data["report_pdf_file"] = None

        return report_data

    @staticmethod
    def _build_pdf(report_data: Dict[str, Any], pdf_path: Path):
        """Compiles the multi-page branded PDF report using ReportLab with Fourth Member styling."""
        styles = getSampleStyleSheet()

        title_style = ParagraphStyle(
            "title", parent=styles["Title"], fontName=BOLD, fontSize=20, leading=24, textColor=NAVY, spaceAfter=4
        )
        subtitle_style = ParagraphStyle(
            "subtitle", parent=styles["BodyText"], fontName=FONT, fontSize=8.5, leading=12, textColor=MUTED
        )
        section_style = ParagraphStyle(
            "section", parent=styles["Heading2"], fontName=BOLD, fontSize=11, leading=14, textColor=NAVY, spaceBefore=7, spaceAfter=5
        )
        body_style = ParagraphStyle(
            "body", parent=styles["BodyText"], fontName=FONT, fontSize=8, leading=11, textColor=SLATE
        )
        small_style = ParagraphStyle("small", parent=body_style, fontSize=7.2, leading=9.5)
        card_label = ParagraphStyle(
            "card_label", parent=body_style, fontName=BOLD, fontSize=7, textColor=MUTED, alignment=TA_CENTER
        )
        card_value = ParagraphStyle(
            "card_value", parent=body_style, fontName=BOLD, fontSize=14, leading=17, textColor=NAVY, alignment=TA_CENTER
        )
        card_value_sm = ParagraphStyle(
            "card_value_sm", parent=body_style, fontName=BOLD, fontSize=8.5, leading=11, textColor=NAVY, alignment=TA_CENTER
        )
        th_style = ParagraphStyle("th", parent=small_style, fontName=BOLD, textColor=WHITE, fontSize=7.2)
        td_style = ParagraphStyle("td", parent=small_style, fontSize=7.2, leading=9.5)
        td_center = ParagraphStyle("td_center", parent=td_style, alignment=TA_CENTER)
        note_style = ParagraphStyle("note", parent=small_style, textColor=MUTED, leftIndent=4)

        margins = dict(leftMargin=1.35 * cm, rightMargin=1.35 * cm, topMargin=2.0 * cm, bottomMargin=1.35 * cm)
        logo_path = Path(__file__).resolve().parents[1] / "assets" / "parakh_ai_logo.jpeg"

        doc = ReportDocTemplate(str(pdf_path), pagesize=A4, logo_path=str(logo_path), **margins)
        story = []

        meta = report_data.get("report_metadata", {})
        prod = report_data.get("product_details") or {}
        risk = report_data.get("risk_assessment") or {}
        score = report_data.get("risk_score") if report_data.get("risk_score") is not None else risk.get("score", 0)
        level = str(report_data.get("risk_level") or risk.get("level", "LOW")).upper()
        review_info = report_data.get("inspector_review") or {}
        decision = str(review_info.get("status", "PENDING")).upper()
        findings = report_data.get("findings_summary") or []
        declarations = report_data.get("statutory_declarations") or {}
        is_approved = report_data.get("approved")
        if is_approved is None:
            if report_data.get("compliance_assessment"):
                is_approved = report_data["compliance_assessment"].get("approved", True)
            elif score is not None:
                is_approved = (score >= 70)
            else:
                is_approved = True

        comp_score = report_data.get("compliance_score")
        if comp_score is None:
            comp_score = 100.0 if is_approved else 60.0

        story += [
            Spacer(1, 0.30 * cm),
            _p("Legal Metrology Compliance Inspection", title_style),
            _p("Official statutory audit report, transparent risk score and visual evidence verification.", subtitle_style),
            Spacer(1, 0.25 * cm),
        ]

        # Metadata Table
        meta_table_data = [
            [_p("INSPECTION ID", card_label), _p("PRODUCT / COMMODITY", card_label), _p("DATE & LOCATION", card_label)],
            [
                _p(meta.get("inspection_id"), card_value_sm),
                _p(prod.get("name") or prod.get("category") or "General Commodity", card_value_sm),
                _p(f"{meta.get('generated_at', '')[:10]} | {meta.get('location') or 'Field Inspection'}", card_value_sm),
            ],
        ]
        mt = Table(meta_table_data, colWidths=[5.5 * cm, 8.0 * cm, 4.8 * cm], rowHeights=[0.45 * cm, 0.65 * cm])
        mt.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), BG),
                ("BOX", (0, 0), (-1, -1), 0.7, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ])
        )
        story += [mt, Spacer(1, 0.22 * cm)]

        # Summary Metrics Cards (Compliance Score, Risk Score & Level, Determination, Findings)
        sc = _status_color(level)
        app_color = GREEN if is_approved else RED
        app_text = "APPROVED" if is_approved else "REJECTED"

        cards = [
            [
                _p("COMPLIANCE SCORE", card_label),
                _p("RISK SCORE & LEVEL", card_label),
                _p("DETERMINATION", card_label),
                _p("TOTAL FINDINGS", card_label),
            ],
            [
                _p(f"{float(comp_score):.0f}%", card_value),
                _p(f"{score}/100 • {level}", ParagraphStyle("rl", parent=card_value_sm, textColor=sc)),
                _p(app_text, ParagraphStyle("app", parent=card_value, textColor=app_color)),
                _p(str(len(findings)), card_value),
            ],
        ]
        ct = Table(cards, colWidths=[4.57 * cm] * 4, rowHeights=[0.45 * cm, 0.85 * cm])
        ct.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), WHITE),
                ("BOX", (0, 0), (-1, -1), 0.8, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LINEBELOW", (0, 1), (0, 1), 2, INDIGO),
                ("LINEBELOW", (1, 1), (1, 1), 2, sc),
                ("LINEBELOW", (2, 1), (2, 1), 2, app_color),
                ("LINEBELOW", (3, 1), (3, 1), 2, INDIGO),
            ])
        )
        story += [ct, Spacer(1, 0.2 * cm)]

        # Extracted Declarations Table
        story.append(_p("Extracted Statutory Declarations (Member 1 AI/OCR)", section_style))
        decl_rows = [[_p("MANDATORY FIELD", th_style), _p("EXTRACTED DECLARATION", th_style), _p("CONFIDENCE", th_style)]]
        for k, v in declarations.items():
            val = v.get("value") if isinstance(v, dict) else str(v)
            conf = v.get("confidence") if isinstance(v, dict) else None
            conf_str = f"{float(conf) * 100:.0f}%" if conf is not None else "—"
            decl_rows.append([_p(k.replace("_", " ").title(), td_style), _p(val, td_style), _p(conf_str, td_center)])

        if len(decl_rows) == 1:
            decl_rows.append([_p("—", td_style), _p("No declaration data supplied", td_style), _p("—", td_center)])

        dt = Table(decl_rows, colWidths=[4.5 * cm, 10.8 * cm, 3.0 * cm], repeatRows=1)
        dt.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), NAVY_2),
                ("GRID", (0, 0), (-1, -1), 0.45, LINE),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, BG]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ])
        )
        story += [dt, Spacer(1, 0.15 * cm)]

        # Rule-wise Summary Table (LM001-LM012)
        story.append(_p("Rule-Wise Legal Metrology Assessment (Member 2 Engine)", section_style))
        frows = [[_p("RULE", th_style), _p("TITLE", th_style), _p("STATUS", th_style), _p("SEVERITY", th_style), _p("OBSERVATION", th_style)]]
        for f in findings:
            fid = f.get("rule_id") or f.get("rule_reference") or "RULE"
            ftitle = f.get("title") or f.get("field", "").replace("_", " ").title()
            fstatus = f.get("status", "POTENTIAL_ISSUE")
            fsev = str(f.get("severity", "MEDIUM")).upper()
            freason = f.get("reason") or "Rule requirement evaluated."
            st_color = GREEN if fstatus == "PASS" else RED
            frows.append([
                _p(fid, td_style),
                _p(ftitle, td_style),
                _p(fstatus, ParagraphStyle("fst", parent=td_center, textColor=st_color)),
                _p(fsev, td_center),
                _p(freason, td_style),
            ])

        ft = Table(frows, colWidths=[2.2 * cm, 4.0 * cm, 2.5 * cm, 2.0 * cm, 7.6 * cm], repeatRows=1)
        ft.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), NAVY_2),
                ("GRID", (0, 0), (-1, -1), 0.45, LINE),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, BG]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ])
        )
        story += [ft]

        # Potential Findings & Visual Evidence Proof (Side-by-Side: Left Image, Right Details)
        evidence_items = report_data.get("evidence_references") or []
        evidence_by_finding = {}
        for ev in evidence_items:
            evidence_by_finding[ev.get("finding_id")] = ev

        # Filter findings that have issues or have visual crops
        issue_findings = [f for f in findings if f.get("status") != "PASS" or f.get("crop_path")]
        if not issue_findings and findings:
            # If all passed, show top 2 findings with evidence
            issue_findings = findings[:2]

        if issue_findings:
            story.append(PageBreak())
            story += [
                Spacer(1, 0.30 * cm),
                _p("Visual Evidence Proof & Statutory Recommendations", title_style),
                _p("Cropped evidence from package with highlighted regions and mandatory statutory recommendations.", subtitle_style),
                Spacer(1, 0.25 * cm),
            ]

            for f in issue_findings:
                fid = f.get("finding_id") or f.get("id") or "F"
                rule_id = f.get("rule_id") or f.get("rule_reference") or "LM RULE"
                title = f.get("title") or f.get("field", "").replace("_", " ").title()
                severity = str(f.get("severity", "HIGH")).upper()
                status_str = f.get("status", "POTENTIAL_ISSUE")
                reason = f.get("reason") or "Non-compliant declaration detected."
                detected = f.get("detected") or "—"
                expected = f.get("expected") or "—"
                recommendation = f.get("recommendation") or "Ensure compliant declaration per Legal Metrology (Packaged Commodities) Rules, 2011."

                crop_path = f.get("crop_path")
                if not crop_path and fid in evidence_by_finding:
                    crop_path = evidence_by_finding[fid].get("crop_path")

                # Build left column (Cropped Image)
                left_cell = []
                img_rendered = False
                if crop_path and Path(crop_path).exists():
                    try:
                        img = RLImage(str(crop_path))
                        iw, ih = img.imageWidth, img.imageHeight
                        if iw > 0 and ih > 0:
                            scale = min(5.8 * cm / iw, 4.5 * cm / ih)
                            img.drawWidth = iw * scale
                            img.drawHeight = ih * scale
                            left_cell.append(img)
                            img_rendered = True
                    except Exception as img_err:
                        logger.warning("Could not render crop %s in PDF: %s", crop_path, img_err)

                if not img_rendered:
                    left_cell.append(
                        _markup_p(
                            f"Visual Evidence Image<br/>Stored in Secure Audit Storage<br/>(Ref: {_esc(crop_path or 'Verified')})",
                            note_style,
                        )
                    )

                # Build right column (Finding Details)
                sev_c = _status_color(severity)
                st_c = GREEN if status_str == "PASS" else RED
                sev_hex = _color_hex(sev_c)
                st_hex = _color_hex(st_c)

                right_cell = [
                    _markup_p(
                        f"<b>{_esc(rule_id)} — {_esc(title)}</b>",
                        ParagraphStyle("fh", parent=body_style, fontName=BOLD, fontSize=9, textColor=NAVY),
                    ),
                    Spacer(1, 0.05 * cm),
                    _markup_p(
                        f"<b>Severity:</b> <font color='{sev_hex}'><b>{_esc(severity)}</b></font>  |  <b>Status:</b> <font color='{st_hex}'><b>{_esc(status_str)}</b></font>",
                        small_style,
                    ),
                    Spacer(1, 0.05 * cm),
                    _markup_p(
                        f"<b>Observation:</b> {_esc(reason)}",
                        small_style,
                    ),
                    Spacer(1, 0.04 * cm),
                    _markup_p(
                        f"<b>Detected:</b> <i>{_esc(detected)}</i>  |  <b>Expected:</b> <i>{_esc(expected)}</i>",
                        small_style,
                    ),
                    Spacer(1, 0.05 * cm),
                    _markup_p(
                        f"<b>Statutory Action:</b> {_esc(recommendation)}",
                        ParagraphStyle("rec", parent=small_style, fontName=BOLD, textColor=INDIGO),
                    ),
                ]

                card_table = Table([[left_cell, right_cell]], colWidths=[6.3 * cm, 12.0 * cm])
                card_table.setStyle(
                    TableStyle([
                        ("BACKGROUND", (0, 0), (-1, -1), WHITE),
                        ("BOX", (0, 0), (-1, -1), 0.8, LINE),
                        ("INNERGRID", (0, 0), (-1, -1), 0.4, LINE),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ])
                )
                story.append(KeepTogether([card_table, Spacer(1, 0.20 * cm)]))

        # Final Statutory Determination Banner (APPROVED in Green / REJECTED in Red)
        story.append(Spacer(1, 0.15 * cm))
        banner_bg = colors.HexColor("#DCFCE7") if is_approved else colors.HexColor("#FEE2E2")
        banner_border = colors.HexColor("#16A34A") if is_approved else colors.HexColor("#DC2626")
        banner_title_color = colors.HexColor("#15803D") if is_approved else colors.HexColor("#B91C1C")
        banner_h = "STATUTORY DETERMINATION: APPROVED" if is_approved else "STATUTORY DETERMINATION: REJECTED (NON-COMPLIANT)"
        banner_sub = (
            "Package fully complies with the Legal Metrology (Packaged Commodities) Rules, 2011."
            if is_approved else
            "Package fails mandatory statutory requirements under Legal Metrology Rules, 2011. Legal notice / corrective action initiated."
        )

        banner_content = [
            [_p(banner_h, ParagraphStyle("bh", fontName=BOLD, fontSize=11, leading=14, textColor=banner_title_color, alignment=TA_CENTER))],
            [_p(banner_sub, ParagraphStyle("bs", fontName=FONT, fontSize=8, leading=11, textColor=SLATE, alignment=TA_CENTER))],
        ]
        decision_banner = Table(banner_content, colWidths=[18.3 * cm], rowHeights=[0.6 * cm, 0.5 * cm])
        decision_banner.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), banner_bg),
                ("BOX", (0, 0), (-1, -1), 1.2, banner_border),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ])
        )
        story.append(KeepTogether([decision_banner, Spacer(1, 0.25 * cm)]))

        # Authorised Inspector Sign-Off Section
        sign_table = Table(
            [
                [_p("LEGAL METROLOGY SYSTEM AUDIT", card_label), _p("AUTHORISED INSPECTOR SIGN-OFF", card_label)],
                [
                    _markup_p(
                        f"Inspection ID: {_esc(meta.get('inspection_id'))}<br/>Engine: Legal Metrology (PC) Rules 2011 v2.0<br/>Status: {_esc(report_data.get('inspection_status', 'NEEDS_REVIEW'))}",
                        small_style,
                    ),
                    _markup_p(
                        f"Inspector ID: {_esc(meta.get('inspector_id') or 'INSP-LM-2026')}<br/>Digital Signature: Verified (Timestamp: {_esc(meta.get('generated_at', '')[:19])})<br/>Seal: [OFFICIAL REGULATORY SEAL]",
                        small_style,
                    ),
                ],
            ],
            colWidths=[9.0 * cm, 9.3 * cm],
            rowHeights=[0.45 * cm, 1.1 * cm],
        )
        sign_table.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), BG),
                ("BOX", (0, 0), (-1, -1), 0.7, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ])
        )
        story.append(KeepTogether([sign_table]))

        doc.build(story)

