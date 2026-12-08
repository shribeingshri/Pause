"""Environment-based configuration for PAUSE."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

DEFAULT_DEV_ORIGINS = ["http://localhost:8000", "http://127.0.0.1:8000"]


class Settings:
    """Application runtime settings loaded from environment variables."""

    def __init__(self) -> None:
        self.app_env: str = os.getenv("APP_ENV", "development").strip().lower() or "development"
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.llm_provider: str = os.getenv("LLM_PROVIDER", "gemini").strip() or "gemini"
        self.llm_model: str = os.getenv("LLM_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"

        raw_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
        if not raw_origins:
            self.allowed_origins: list[str] = list(DEFAULT_DEV_ORIGINS) if self.app_env != "production" else []
        elif raw_origins == "*":
            self.allowed_origins = ["*"]
        else:
            self.allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

        self.port: int = int(os.getenv("PORT", "8000"))
        self.max_text_length: int = int(os.getenv("MAX_TEXT_LENGTH", "6000"))
        self.max_request_bytes: int = int(os.getenv("MAX_REQUEST_BYTES", "32768"))
        self.rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
        self.rate_limit_backend: str = os.getenv("RATE_LIMIT_BACKEND", "memory").strip().lower() or "memory"
        self.rate_limit_db_path: Path = Path(
            os.getenv("RATE_LIMIT_DB_PATH", str(ROOT_DIR / ".pause_ratelimit.sqlite3"))
        )
        self.gemini_daily_budget: int = int(os.getenv("GEMINI_DAILY_BUDGET", "200"))
        self.urlhaus_daily_budget: int = int(os.getenv("URLHAUS_DAILY_BUDGET", "500"))
        self.artifacts_dir: Path = Path(os.getenv("ARTIFACTS_DIR", str(ROOT_DIR / "artifacts")))
        self.data_dir: Path = Path(os.getenv("DATA_DIR", str(ROOT_DIR / "data")))
        self.llm_timeout_seconds: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "8.0"))
        self.urlhaus_auth_key: str = os.getenv("URLHAUS_AUTH_KEY", "").strip()
        self.urlhaus_timeout_seconds: float = float(os.getenv("URLHAUS_TIMEOUT_SECONDS", "5.0"))
        self.urlhaus_cache_ttl_seconds: int = int(os.getenv("URLHAUS_CACHE_TTL_SECONDS", "900"))
        self.urlhaus_max_urls: int = int(os.getenv("URLHAUS_MAX_URLS", "5"))
        self.max_url_length: int = int(os.getenv("MAX_URL_LENGTH", "2048"))

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def llm_enabled(self) -> bool:
        return bool(self.gemini_api_key) and self.llm_provider.lower() == "gemini"

    @property
    def urlhaus_enabled(self) -> bool:
        return bool(self.urlhaus_auth_key)

    def validate_production_security(self) -> None:
        """Fail safely in production if mandatory CORS/security settings are missing or insecure."""
        if not self.is_production:
            return
        if not self.allowed_origins or "*" in self.allowed_origins:
            raise RuntimeError(
                "Production startup blocked: ALLOWED_ORIGINS must be explicitly set to trusted origins (not '*')."
            )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
