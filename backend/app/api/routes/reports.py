from pathlib import Path
from typing import Dict, Any, Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import require_inspector
from app.models.user import User
from app.services.report_service import ReportService

router = APIRouter(tags=["Reports"])


@router.get(
    "/inspection/{inspection_id}/report",
    summary="Generate Inspection Compliance Report (JSON / PDF)",
)
def get_inspection_report(
    inspection_id: str,
    format: Optional[str] = Query("json", description="Output format: 'json' or 'pdf'"),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):

    """
    Generates and returns the compliance assessment report for an inspection,
    including product details, detected statutory declarations, rule references,
    evidence crops, risk scores, and inspector verification statuses.

    - By default returns the structured JSON report with file links.
    - Set `?format=pdf` to download the official multi-page branded PDF report.
    """
    report_data = ReportService.generate_inspection_report(db=db, inspection_id_str=inspection_id)

    if format and format.lower() == "pdf":
        pdf_path = report_data.get("report_pdf_file")
        if not pdf_path or not Path(pdf_path).is_file():
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="PDF report could not be generated for this inspection.",
            )
        return FileResponse(
            path=pdf_path,
            media_type="application/pdf",
            filename=f"PARAKH_Report_{inspection_id}.pdf",
        )

    return report_data
