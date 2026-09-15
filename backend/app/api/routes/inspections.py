from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import require_inspector
from app.models.user import User
from app.schemas.inspection import (
    InspectionCreate,
    InspectionResponse,
    InspectionSummaryResponse,
    DashboardStatsResponse,
)
from app.schemas.result import InspectionDetailResponse, FindingResponse
from app.services.inspection_service import InspectionService

router = APIRouter(tags=["Inspections"])


@router.get(
    "/inspections",
    response_model=List[InspectionSummaryResponse],
    summary="List All Inspections",
)
def list_inspections(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Lists all inspections with metadata, product name, risk level, and status."""
    return InspectionService.list_inspections(db=db, skip=skip, limit=limit)



@router.get(
    "/dashboard/stats",
    response_model=DashboardStatsResponse,
    summary="Get Dashboard Statistics",
)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Returns aggregated stats: today's inspections, pending review, high risk, completed."""
    return InspectionService.get_dashboard_stats(db=db)


@router.post(
    "/inspection",
    response_model=InspectionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Inspection",
)
def create_inspection(
    data: InspectionCreate,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Creates a new inspection record in CREATED status."""
    return InspectionService.create_inspection(db=db, data=data)


@router.post(
    "/inspection/{inspection_id}/analyze",
    response_model=InspectionDetailResponse,
    summary="Run AI & Compliance Analysis",
)
async def analyze_inspection(
    inspection_id: str,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """
    Executes the end-to-end analysis pipeline:
    - Member 1 OCR extraction
    - Member 2 Statutory compliance rules evaluation
    - Member 4 Evidence bounding boxes & risk scoring
    """
    return await InspectionService.run_full_analysis(db=db, inspection_id_str=inspection_id)


@router.get(
    "/inspection/{inspection_id}",
    response_model=InspectionDetailResponse,
    summary="Get Inspection Details",
)
def get_inspection(
    inspection_id: str,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Fetches complete inspection record including product, declarations, findings, evidence, and risk."""
    return InspectionService.get_inspection_detail(db=db, inspection_id_str=inspection_id)


@router.get(
    "/inspection/{inspection_id}/findings",
    response_model=List[FindingResponse],
    summary="Get Inspection Findings",
)
def get_inspection_findings(
    inspection_id: str,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Retrieves all compliance findings detected for an inspection."""
    detail = InspectionService.get_inspection_detail(db=db, inspection_id_str=inspection_id)
    return detail.findings

