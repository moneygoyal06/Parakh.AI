
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.auth import require_inspector
from app.models.user import User
from app.schemas.decision import (
    InspectorVerificationRequest,
    InspectorVerificationResponse,
)
from app.services.inspection_service import InspectionService

router = APIRouter(tags=["Inspector Verification"])


@router.post(
    "/finding/{finding_id}/verify",
    response_model=InspectorVerificationResponse,
    summary="Verify Finding as Human Inspector",
)
def verify_finding(
    finding_id: str,
    payload: InspectorVerificationRequest,
    db: Session = Depends(get_db),
    current_inspector: User = Depends(require_inspector),
):

    """
    Submits inspector verification decision for an AI-detected finding.
    Decisions: VERIFIED | REJECTED | FALSE_POSITIVE | NEEDS_FURTHER_REVIEW.
    Human decision cannot be overridden by AI.
    """
    return InspectionService.verify_finding(
        db=db,
        finding_id_str=finding_id,
        data=payload,
    )
