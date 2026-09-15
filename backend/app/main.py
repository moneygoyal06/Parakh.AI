import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import sqlalchemy
from app.core.config import settings
from app.core.database import Base, engine, SessionLocal
import app.models  # Ensure all SQLAlchemy models are registered before create_all
from app.api.routes import api_router
from app.compliance.seeder import seed_compliance_rules

# Configure application logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("parakh.main")


def ensure_database_schema():
    Base.metadata.create_all(bind=engine)
    new_report_cols = [
        ("reporter_name", "VARCHAR(255)"),
        ("reporter_mobile", "VARCHAR(50)"),
        ("shop_name", "VARCHAR(255)"),
        ("shopkeeper_name", "VARCHAR(255)"),
        ("shop_address", "TEXT"),
        ("city", "VARCHAR(100)"),
        ("state", "VARCHAR(100)"),
        ("latitude", "FLOAT"),
        ("longitude", "FLOAT"),
        ("brand", "VARCHAR(255)"),
        ("category", "VARCHAR(100)"),
        ("barcode", "VARCHAR(100)"),
        ("batch_number", "VARCHAR(100)"),
        ("mrp", "FLOAT"),
        ("charged_price", "FLOAT"),
        ("excess_amount", "FLOAT"),
        ("violation_type", "VARCHAR(100)"),
        ("purchase_date", "VARCHAR(50)"),
        ("purchase_time", "VARCHAR(50)"),
        ("priority", "VARCHAR(50) DEFAULT 'MEDIUM'"),
        ("priority_reasons", "TEXT"),
        ("assigned_state", "VARCHAR(100)"),
        ("assigned_city", "VARCHAR(100)"),
        ("assigned_authority", "VARCHAR(255)"),
        ("assigned_inspector_id", "INTEGER"),
        ("evidence_items", "TEXT"),
        ("action_logs", "TEXT"),
        ("consumer_latitude", "FLOAT"),
        ("consumer_longitude", "FLOAT"),
        ("consumer_address", "TEXT"),
        ("shop_proximity_distance", "FLOAT"),
        ("shop_location_status", "VARCHAR(50)"),
        ("ocr_analysis", "TEXT"),
    ]
    new_user_cols = [
        ("mobile", "VARCHAR(50)"),
        ("state", "VARCHAR(100)"),
        ("city", "VARCHAR(100)"),
        ("latitude", "FLOAT"),
        ("longitude", "FLOAT"),
        ("jurisdiction", "VARCHAR(255)"),
        ("designation", "VARCHAR(255)"),
        ("verification_status", "VARCHAR(50) DEFAULT 'PENDING'"),
    ]
    try:
        with engine.connect() as conn:
            for col_name, col_type in new_report_cols:
                try:
                    conn.execute(
                        sqlalchemy.text(f"ALTER TABLE reports ADD COLUMN IF NOT EXISTS {col_name} {col_type};")
                    )
                    conn.commit()
                except Exception:
                    try:
                        conn.rollback()
                        conn.execute(sqlalchemy.text(f"ALTER TABLE reports ADD COLUMN {col_name} {col_type};"))
                        conn.commit()
                    except Exception:
                        pass
            for col_name, col_type in new_user_cols:
                try:
                    conn.execute(
                        sqlalchemy.text(f"ALTER TABLE users ADD COLUMN IF NOT EXISTS {col_name} {col_type};")
                    )
                    conn.commit()
                except Exception:
                    try:
                        conn.rollback()
                        conn.execute(sqlalchemy.text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type};"))
                        conn.commit()
                    except Exception:
                        pass
    except Exception as e:
        logger.warning("Migration notice: %s", e)

# Run schema upgrade at module load
ensure_database_schema()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing PARAKH AI database schema...")
    ensure_database_schema()

    # Seed statutory LMPC compliance rules
    try:
        with SessionLocal() as db:
            seed_compliance_rules(db)
    except Exception as e:
        logger.warning("Could not automatically seed compliance rules: %s", e)
    # Ensure storage paths exist
    _ = settings.images_dir
    _ = settings.crops_dir
    _ = settings.reports_dir
    logger.info("PARAKH AI backend initialized successfully.")
    yield


app = FastAPI(
    title="PARAKH AI Backend",
    description="AI-Powered Legal Metrology Compliance & Inspector Assistance Platform",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# CORS Middleware - Allow localhost, 127.0.0.1, and private network IPs (192.168.x.x, 10.x.x.x, 172.16-31.x.x) for mobile & LAN testing
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2[0-9]|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include all API routes
app.include_router(api_router)

# Mount local storage for serving uploaded images and generated crops
app.mount("/storage", StaticFiles(directory=settings.storage_path), name="storage")


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "PARAKH AI Backend is running",
        "docs_url": "/docs",
        "health_url": "/health",
    }