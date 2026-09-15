from fastapi import APIRouter
from .health import router as health_router
from .inspections import router as inspections_router
from .images import router as images_router
from .findings import router as findings_router
from .reports import router as reports_router
from .supply_inspection import router as supply_inspection_router
from .auth import router as auth_router
from .user_reports import router as user_reports_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(user_reports_router)
api_router.include_router(inspections_router)
api_router.include_router(images_router)
api_router.include_router(findings_router)
api_router.include_router(reports_router)
api_router.include_router(supply_inspection_router)

__all__ = [
    "api_router",
    "health_router",
    "auth_router",
    "user_reports_router",
    "inspections_router",
    "images_router",
    "findings_router",
    "reports_router",
    "supply_inspection_router",
]


