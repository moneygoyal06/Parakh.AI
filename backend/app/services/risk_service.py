import logging
from typing import List
from sqlalchemy.orm import Session

from app.models.finding import Finding
from app.models.inspection import Inspection
from app.schemas.risk import RiskAssessment
from app.services.m4_risk_adapter import Member4RiskAdapter

logger = logging.getLogger("parakh.risk_service")


class RiskService:
    @staticmethod
    def calculate_risk(findings: List[Finding]) -> RiskAssessment:
        """
        Calculates a deterministic risk score (0-100) and severity level based on findings
        using Member 4's weighted risk calculation formula.
        NOTE: Evaluated assistance scoring; final determinations are made by the inspector.
        """
        try:
            return Member4RiskAdapter.calculate_risk(findings)
        except Exception as e:
            logger.error("Member 4 risk calculation failed, using fallback: %s", e, exc_info=True)
            return RiskAssessment(
                score=10,
                level="LOW",
                notes="Fallback baseline risk score.",
            )

    @classmethod
    def apply_risk_to_inspection(
        cls,
        db: Session,
        inspection: Inspection,
        findings: List[Finding],
    ) -> RiskAssessment:
        """Calculates and updates risk score and level directly on the inspection model."""
        risk = cls.calculate_risk(findings)
        inspection.risk_score = risk.score
        inspection.risk_level = risk.level
        db.commit()
        db.refresh(inspection)
        return risk
