"""Application configuration and validated settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Validated runtime settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    APP_NAME: str = "Garment Connect Intelligence API"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: Literal["development", "staging", "production", "test"] = "development"

    # Gemini AI configuration
    GEMINI_API_KEY: SecretStr | None = Field(default=None)
    GEMINI_MODEL: str = Field(default="gemini-3.1-flash-lite", min_length=1)
    GEMINI_TIMEOUT_SECONDS: int = Field(default=15, ge=5, le=120)
    GEMINI_MAX_RETRIES: int = Field(default=2, ge=1, le=5)
    GEMINI_MAX_CONTEXT_CHARS: int = Field(default=24000, ge=2000, le=120000)

    # Supabase configuration
    SUPABASE_URL: str = Field(default="")
    SUPABASE_ANON_KEY: SecretStr | None = Field(default=None)
    SUPABASE_SERVICE_ROLE_KEY: SecretStr | None = Field(default=None)
    SUPABASE_JWT_SECRET: SecretStr | None = Field(default=None)
    SUPABASE_JWKS_URL: str = Field(default="")
    SUPABASE_JWT_AUDIENCE: str = Field(default="authenticated")

    # Security & upload limits
    FRONTEND_ORIGINS: str = Field(default="http://localhost:5173,http://localhost:3000")
    MAX_UPLOAD_SIZE_MB: int = Field(default=10, ge=1, le=50)
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = Field(default=120, ge=10, le=5000)

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def _normalize_environment(cls, value: str) -> str:
        return (value or "development").strip().lower()

    @field_validator("SUPABASE_URL", "SUPABASE_JWKS_URL", mode="before")
    @classmethod
    def _strip_url(cls, value: str | None) -> str:
        return (value or "").strip().rstrip("/")

    @property
    def cors_origins(self) -> list[str]:
        """Return parsed list of allowed frontend origins."""
        return [
            origin.strip()
            for origin in self.FRONTEND_ORIGINS.split(",")
            if origin.strip()
        ]

    @property
    def effective_jwks_url(self) -> str:
        """Resolve Supabase JWKS endpoint from explicit setting or project URL."""
        if self.SUPABASE_JWKS_URL:
            return self.SUPABASE_JWKS_URL
        if self.SUPABASE_URL:
            return f"{self.SUPABASE_URL}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def max_upload_bytes(self) -> int:
        """Maximum allowed upload payload in bytes."""
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def is_supabase_configured(self) -> bool:
        """Return True when Supabase URL and at least one API key are set."""
        has_key = bool(
            (self.SUPABASE_SERVICE_ROLE_KEY and self.SUPABASE_SERVICE_ROLE_KEY.get_secret_value())
            or (self.SUPABASE_ANON_KEY and self.SUPABASE_ANON_KEY.get_secret_value())
        )
        return bool(self.SUPABASE_URL and has_key)

    @property
    def is_gemini_configured(self) -> bool:
        """Return True when a Gemini API key is configured."""
        return bool(self.GEMINI_API_KEY and self.GEMINI_API_KEY.get_secret_value().strip())

    def get_secret(self, name: str) -> str:
        """Safely retrieve a secret string value without exposing it in logs."""
        val = getattr(self, name, None)
        if isinstance(val, SecretStr):
            return val.get_secret_value()
        return str(val or "")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Cached settings singleton."""
    return Settings()
