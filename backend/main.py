"""Garment Connect (FinanceAI) FastAPI Backend Application Entrypoint."""

from __future__ import annotations

import logging
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import dashboard, decision_support, financial, grants, operations, research, stocks
from app.config import Settings, get_settings
from app.database.supabase import SupabaseManager
from app.dependencies import get_supabase_manager
from app.schemas.common import HealthComponentStatus, HealthResponse
from app.utils.error_handlers import RateLimitError, register_exception_handlers

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)


class InMemoryRateLimiter:
    """Lightweight sliding-window per-client rate limiter."""

    def __init__(self, max_requests_per_minute: int) -> None:
        self._limit = max_requests_per_minute
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        window_start = now - 60.0
        bucket = self._buckets[key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()
        if len(bucket) >= self._limit:
            raise RateLimitError()
        bucket.append(now)


def create_app(settings_override: Settings | None = None) -> FastAPI:
    settings = settings_override or get_settings()

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "AI-powered financial, cross-border, operations, and management decision-support "
            "backend for the Garment Connect textile and garment industry platform."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    if settings_override is not None:
        app.dependency_overrides[get_settings] = lambda: settings_override

    rate_limiter = InMemoryRateLimiter(settings.RATE_LIMIT_REQUESTS_PER_MINUTE)

    @app.middleware("http")
    async def request_context_and_rate_limit(request: Request, call_next) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id
        if request.method != "OPTIONS" and request.url.path != "/health" and settings.ENVIRONMENT != "test":
            client_ip = request.client.host if request.client else "unknown"
            try:
                rate_limiter.check(client_ip)
            except RateLimitError as exc:
                return JSONResponse(
                    status_code=429,
                    content={
                        "success": False,
                        "detail": exc.message,
                        "error_code": exc.error_code,
                        "request_id": request_id,
                    },
                    headers={"X-Request-ID": request_id},
                )
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    # Register CORSMiddleware LAST so it wraps all responses (including 4xx/5xx/429)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Company-ID", "X-Request-ID"],
    )

    register_exception_handlers(app)

    @app.get("/health", response_model=HealthResponse, tags=["Health"])
    def health_check(
        app_settings: Settings = Depends(get_settings),
        supabase_mgr: SupabaseManager = Depends(get_supabase_manager),
    ) -> HealthResponse:
        """Report service health, Supabase PostgreSQL connectivity, and Gemini configuration."""
        db_health = supabase_mgr.check_health()
        overall_status = "healthy"
        if db_health.configured and not db_health.connected:
            overall_status = "degraded"

        return HealthResponse(
            status=overall_status,
            service=app_settings.APP_NAME,
            version=app_settings.APP_VERSION,
            environment=app_settings.ENVIRONMENT,
            timestamp=datetime.now(timezone.utc),
            database=HealthComponentStatus(
                status="connected" if db_health.connected else db_health.mode,
                configured=db_health.configured,
                detail=db_health.detail,
            ),
            ai=HealthComponentStatus(
                status="configured" if app_settings.is_gemini_configured else "unconfigured",
                configured=app_settings.is_gemini_configured,
                detail=f"Model configured: {app_settings.GEMINI_MODEL}",
            ),
        )

    api_prefix = settings.API_V1_PREFIX
    app.include_router(dashboard.router, prefix=api_prefix)
    app.include_router(financial.router, prefix=api_prefix)
    app.include_router(operations.router, prefix=api_prefix)
    app.include_router(decision_support.router, prefix=api_prefix)
    app.include_router(research.router, prefix=api_prefix)
    app.include_router(grants.router, prefix=api_prefix)
    app.include_router(stocks.router, prefix=api_prefix)

    return app


app = create_app()
