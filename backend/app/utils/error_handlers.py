"""Centralized application exceptions and FastAPI error handlers."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("garment_connect.errors")


class AppError(Exception):
    """Base domain exception with HTTP status and machine-readable code."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        error_code: str = "APP_ERROR",
        details: Any | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.details = details


class AuthenticationError(AppError):
    """Raised when credentials or JWT tokens are missing or invalid."""

    def __init__(self, message: str = "Authentication required.", details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=status.HTTP_401_UNAUTHORIZED,
            error_code="AUTHENTICATION_FAILED",
            details=details,
        )


class AuthorizationError(AppError):
    """Raised when an authenticated user lacks role or organisation access."""

    def __init__(self, message: str = "Insufficient permissions for this resource.", details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="FORBIDDEN",
            details=details,
        )


class ValidationError(AppError):
    """Raised when input files, rows, or payloads fail validation."""

    def __init__(self, message: str, details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=422,
            error_code="VALIDATION_ERROR",
            details=details,
        )


class NotFoundError(AppError):
    """Raised when a requested record does not exist within the organisation."""

    def __init__(self, message: str = "Requested resource was not found.", details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="NOT_FOUND",
            details=details,
        )


class DuplicateRecordError(AppError):
    """Raised when a duplicate dataset or record import is detected."""

    def __init__(self, message: str = "Duplicate record detected.", details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=status.HTTP_409_CONFLICT,
            error_code="DUPLICATE_RECORD",
            details=details,
        )


class RateLimitError(AppError):
    """Raised when client or upstream rate limit is exceeded."""

    def __init__(self, message: str = "Rate limit exceeded. Please retry shortly.", details: Any | None = None) -> None:
        super().__init__(
            message,
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            error_code="RATE_LIMIT_EXCEEDED",
            details=details,
        )


class ExternalServiceError(AppError):
    """Raised when Gemini AI or Supabase external services fail."""

    def __init__(
        self,
        message: str = "Upstream AI or database service unavailable.",
        status_code: int = status.HTTP_502_BAD_GATEWAY,
        details: Any | None = None,
    ) -> None:
        super().__init__(
            message,
            status_code=status_code,
            error_code="EXTERNAL_SERVICE_ERROR",
            details=details,
        )


def _error_payload(
    *,
    detail: str,
    error_code: str,
    request_id: str,
    errors: Any | None = None,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "success": False,
        "detail": detail,
        "error_code": error_code,
        "request_id": request_id,
    }
    if errors is not None:
        payload["errors"] = errors
    return payload


def register_exception_handlers(app: FastAPI) -> None:
    """Attach consistent JSON exception handlers to the FastAPI app."""

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
        headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
        return JSONResponse(
            status_code=exc.status_code,
            headers=headers,
            content=_error_payload(
                detail=exc.message,
                error_code=exc.error_code,
                request_id=request_id,
                errors=exc.details,
            ),
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: HTTPException) -> JSONResponse:
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
        detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return JSONResponse(
            status_code=exc.status_code,
            headers=exc.headers,
            content=_error_payload(
                detail=detail,
                error_code=f"HTTP_{exc.status_code}",
                request_id=request_id,
                errors=None if isinstance(exc.detail, str) else exc.detail,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
        safe_errors = [
            {
                "loc": list(err.get("loc", [])),
                "msg": err.get("msg", "Invalid value"),
                "type": err.get("type", "value_error"),
            }
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_error_payload(
                detail="Request validation failed.",
                error_code="REQUEST_VALIDATION_ERROR",
                request_id=request_id,
                errors=safe_errors,
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
        logger.exception("Unhandled exception [request_id=%s]: %s", request_id, type(exc).__name__)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload(
                detail="An internal server error occurred.",
                error_code="INTERNAL_SERVER_ERROR",
                request_id=request_id,
            ),
        )
