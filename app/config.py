"""Environment-based configuration for PAUSE."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")


class Settings:
    """Application runtime settings loaded from environment variables."""

    def __init__(self) -> None:
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.llm_provider: str = os.getenv("LLM_PROVIDER", "gemini").strip() or "gemini"
        self.llm_model: str = os.getenv("LLM_MODEL", "gemini-2.0-flash").strip() or "gemini-2.0-flash"
        raw_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
        self.allowed_origins: list[str] = (
            ["*"]
            if raw_origins == "*" or not raw_origins
            else [o.strip() for o in raw_origins.split(",") if o.strip()]
        )
        self.port: int = int(os.getenv("PORT", "8000"))
        self.max_text_length: int = int(os.getenv("MAX_TEXT_LENGTH", "6000"))
        self.rate_limit_per_minute: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
        self.artifacts_dir: Path = Path(os.getenv("ARTIFACTS_DIR", str(ROOT_DIR / "artifacts")))
        self.data_dir: Path = Path(os.getenv("DATA_DIR", str(ROOT_DIR / "data")))
        self.llm_timeout_seconds: float = float(os.getenv("LLM_TIMEOUT_SECONDS", "8.0"))
        self.urlhaus_auth_key: str = os.getenv("URLHAUS_AUTH_KEY", "").strip()
        self.urlhaus_timeout_seconds: float = float(os.getenv("URLHAUS_TIMEOUT_SECONDS", "5.0"))
        self.urlhaus_cache_ttl_seconds: int = int(os.getenv("URLHAUS_CACHE_TTL_SECONDS", "900"))
        self.urlhaus_max_urls: int = int(os.getenv("URLHAUS_MAX_URLS", "5"))

    @property
    def llm_enabled(self) -> bool:
        return bool(self.gemini_api_key) and self.llm_provider.lower() == "gemini"

    @property
    def urlhaus_enabled(self) -> bool:
        return bool(self.urlhaus_auth_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
