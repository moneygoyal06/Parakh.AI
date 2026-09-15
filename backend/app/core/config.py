from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "sqlite:///./parakh.db"
    gemini_api_key: str = ""
    storage_path: str = "./storage"
    environment: str = "development"
    supply_concurrency_limit: int = 6  # Configurable concurrency pool: 5-10 simultaneous jobs
    gemini_timeout_seconds: float = 30.0

    # Authentication & Google OAuth
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/auth/google/callback"
    jwt_secret: str = "parakh-ai-auth-secret-key-2026-sih-compliance"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7  # 7 days
    inspector_emails: str = "r.sharma@legalmetrology.gov.in,inspector@parakh.gov.in"
    frontend_url: str = "http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def base_storage_dir(self) -> Path:
        p = Path(self.storage_path)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def storage_dir(self) -> Path:
        return self.base_storage_dir

    @property
    def images_dir(self) -> Path:
        p = self.base_storage_dir / "images"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def crops_dir(self) -> Path:
        p = self.base_storage_dir / "crops"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def reports_dir(self) -> Path:
        p = self.base_storage_dir / "reports"
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()