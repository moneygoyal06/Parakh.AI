from typing import List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import require_inspector
from app.models.user import User
from app.schemas.supply_inspection import (
    SupplyInspectionCreate,
    SupplyInspectionResponse,
    SupplyInspectionStatusResponse,
    SupplyInspectionDetailResponse,
    InspectorDecisionRequest,
    InspectorDecisionResponse,
    SupplyInspectionSummaryItem,
)
from app.services.supply_service import SupplyService

router = APIRouter(tags=["Supply Inspection"])


@router.post(
    "/supply-inspection",
    response_model=SupplyInspectionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create Supply Consignment",
)
def create_supply_inspection(
    data: SupplyInspectionCreate,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Creates a new Supply Consignment Inspection record in CREATED status."""
    return SupplyService.create_supply_inspection(db=db, data=data)



@router.post(
    "/supply-inspection/{supply_id}/upload",
    response_model=SupplyInspectionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload Batch Images (Up to 50)",
)
async def upload_supply_images(
    supply_id: str,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Uploads multiple commodity images (up to 50) for batch screening."""
    return await SupplyService.add_product_images(db=db, supply_id=supply_id, files=files)


@router.post(
    "/supply-inspection/{supply_id}/analyze",
    response_model=SupplyInspectionStatusResponse,
    summary="Trigger Batch AI Screening",
)
async def analyze_supply(
    supply_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """
    Triggers concurrent batch screening across all uploaded images in the consignment.
    Updates stages: Preprocessing -> OCR -> Rules -> Risk Scoring -> Priority Ranking.
    """
    status_resp = SupplyService.get_status(db=db, supply_id=supply_id)
    # Launch worker in background
    background_tasks.add_task(SupplyService.run_batch_analysis, supply_id)
    return status_resp


@router.get(
    "/supply-inspection/{supply_id}/status",
    response_model=SupplyInspectionStatusResponse,
    summary="Poll Consignment Screening Status",
)
def get_supply_status(
    supply_id: str,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Returns live progress: total, processed, failed, status, and current stage."""
    return SupplyService.get_status(db=db, supply_id=supply_id)


@router.get(
    "/supply-inspection/{supply_id}",
    response_model=SupplyInspectionDetailResponse,
    summary="Get Consignment Risk Dashboard & Priority Queue",
)
def get_supply_detail(
    supply_id: str,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Returns complete consignment overview, summary metrics, and products ranked by risk."""
    return SupplyService.get_supply_detail(db=db, supply_id=supply_id)


@router.post(
    "/supply-inspection/{supply_id}/product/{product_id}/decision",
    response_model=InspectorDecisionResponse,
    summary="Record Inspector Decision",
)
def record_decision(
    supply_id: str,
    product_id: str,
    data: InspectorDecisionRequest,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Records inspector review decision: confirm_finding, needs_review, false_positive, mark_for_physical_inspection."""
    return SupplyService.record_decision(db=db, supply_id=supply_id, product_id=product_id, data=data)


@router.post(
    "/supply-inspection/{supply_id}/retry",
    response_model=SupplyInspectionStatusResponse,
    summary="Retry Failed Consignment Images",
)
async def retry_failed(
    supply_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Retries processing on any images that previously encountered failures."""
    SupplyService.retry_failed(db=db, supply_id=supply_id)
    background_tasks.add_task(SupplyService.run_batch_analysis, supply_id)
    return SupplyService.get_status(db=db, supply_id=supply_id)


@router.get(
    "/supply-inspection/{supply_id}/export",
    summary="Export Consignment Report (CSV)",
)
def export_supply_report(
    supply_id: str,
    format: str = Query("csv", pattern="^(csv|pdf)$"),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Exports structured consignment inspection report with priority queue and inspector decisions."""
    csv_content = SupplyService.export_csv(db=db, supply_id=supply_id)
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=PARAKH_Supply_{supply_id}.csv"
        },
    )


@router.get(
    "/supply-inspections",
    response_model=List[SupplyInspectionSummaryItem],
    summary="List All Consignment Inspections",
)
def list_supply_inspections(
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):
    """Lists all previously created supply inspections."""
    return SupplyService.list_all(db=db, limit=limit)

