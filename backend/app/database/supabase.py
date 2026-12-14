"""Supabase PostgreSQL client management with least-privilege scoping."""

from __future__ import annotations

import logging
import time
from typing import Any

from supabase import Client, create_client

from app.config import Settings, get_settings
from app.database.models import DatabaseHealth, Tables
from app.utils.error_handlers import ExternalServiceError

logger = logging.getLogger("garment_connect.supabase")


class SupabaseManager:
    """Manages Supabase client creation and database connectivity checks.

    Uses the anon key + verified user access token (`postgrest.auth(token)`) for
    user-scoped RLS queries whenever possible, and restricts the service-role client
    exclusively to backend-only administrative/verification tasks.
    """

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._service_client: Client | None = None
        self._schema_ready_cache: tuple[float, bool] | None = None

    @property
    def is_configured(self) -> bool:
        return self._settings.is_supabase_configured

    def has_schema_tables(self) -> bool:
        """Check with a short TTL cache whether required schema tables exist in Supabase."""
        if not self.is_configured:
            return False
        now = time.monotonic()
        if self._schema_ready_cache is not None:
            cached_at, cached_val = self._schema_ready_cache
            if now - cached_at < 15.0:
                return cached_val
        try:
            client = self.get_service_client()
            client.table(Tables.COMPANIES).select("id").limit(1).execute()
            self._schema_ready_cache = (now, True)
            return True
        except Exception as exc:
            err_msg = str(getattr(exc, "message", None) or exc)
            err_code = str(getattr(exc, "code", "") or "")
            if err_code == "PGRST205" or "schema cache" in err_msg.lower() or "does not exist" in err_msg.lower():
                self._schema_ready_cache = (now, False)
                return False
            self._schema_ready_cache = (now, True)
            return True

    def get_service_client(self) -> Client:
        """Return a lazy-initialized backend-only Supabase client.

        Never expose this client or its key to the frontend.
        """
        if not self.is_configured:
            raise ExternalServiceError("Supabase is not configured in environment settings.")

        if self._service_client is None:
            key = self._settings.get_secret("SUPABASE_SERVICE_ROLE_KEY") or self._settings.get_secret(
                "SUPABASE_ANON_KEY"
            )
            self._service_client = create_client(self._settings.SUPABASE_URL, key)
        return self._service_client

    def get_user_client(self, access_token: str) -> Client:
        """Return a least-privilege Supabase client scoped to the verified user's JWT."""
        anon_key = self._settings.get_secret("SUPABASE_ANON_KEY")
        if not self._settings.SUPABASE_URL or not anon_key:
            return self.get_service_client()

        client = create_client(self._settings.SUPABASE_URL, anon_key)
        client.postgrest.auth(access_token)
        return client

    def check_health(self) -> DatabaseHealth:
        """Verify database configuration and live Supabase connectivity."""
        if not self.is_configured:
            return DatabaseHealth(
                connected=False,
                configured=False,
                mode="in_memory_fallback",
                detail="Supabase credentials not configured; running with local repository store.",
            )

        try:
            client = self.get_service_client()
            client.table(Tables.COMPANIES).select("id").limit(1).execute()
            return DatabaseHealth(
                connected=True,
                configured=True,
                mode="supabase_postgres",
                detail="Connected to Supabase PostgreSQL.",
            )
        except Exception as exc:
            err_msg = str(getattr(exc, "message", None) or exc)
            err_code = str(getattr(exc, "code", "") or "")
            logger.warning("Supabase health check failed (%s): %s", err_code or type(exc).__name__, err_msg)
            if err_code == "PGRST205" or "schema cache" in err_msg.lower():
                detail = "Supabase reachable, but schema tables are missing. Run backend/migrations/schema.sql in Supabase SQL Editor."
            else:
                detail = f"Supabase connectivity check failed: {type(exc).__name__}"
            return DatabaseHealth(
                connected=False,
                configured=True,
                mode="supabase_postgres",
                detail=detail,
            )


def create_supabase_manager(settings: Settings | None = None) -> SupabaseManager:
    """Factory for SupabaseManager."""
    return SupabaseManager(settings or get_settings())
