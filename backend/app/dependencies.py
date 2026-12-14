"""Reusable FastAPI dependency providers for services, authentication, and authorisation."""

from __future__ import annotations

from functools import lru_cache
from typing import Callable

from fastapi import Depends, Header, Query, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings
from app.database.repositories import DataRepository, InMemoryStore
from app.database.supabase import SupabaseManager, create_supabase_manager
from app.security.authentication import AuthenticatedUser, SupabaseJWTVerifier
from app.security.authorization import (
    AuthorizedContext,
    enforce_permission,
    resolve_authorized_context,
)
from app.security.permissions import Permission
from app.services.context_service import ContextService
from app.services.data_processing import DataProcessingService
from app.services.decision_service import DecisionService
from app.services.financial_service import FinancialService
from app.services.gemini_service import GeminiService
from app.services.grants_service import GrantsService
from app.services.operations_service import OperationsService
from app.services.research_service import ResearchService
from app.services.stock_service import StockAndVoiceService
from app.utils.error_handlers import AuthenticationError

bearer_scheme = HTTPBearer(auto_error=False)


@lru_cache(maxsize=1)
def get_in_memory_store() -> InMemoryStore:
    return InMemoryStore()


@lru_cache(maxsize=1)
def get_supabase_manager() -> SupabaseManager:
    return create_supabase_manager(get_settings())


def get_repository(
    supabase_mgr: SupabaseManager = Depends(get_supabase_manager),
    memory_store: InMemoryStore = Depends(get_in_memory_store),
) -> DataRepository:
    return DataRepository(supabase_manager=supabase_mgr, memory_store=memory_store)


def get_gemini_service(settings: Settings = Depends(get_settings)) -> GeminiService:
    return GeminiService(settings=settings)


def get_context_service(
    repo: DataRepository = Depends(get_repository),
    settings: Settings = Depends(get_settings),
) -> ContextService:
    return ContextService(repository=repo, settings=settings)


def get_data_processing_service(
    repo: DataRepository = Depends(get_repository),
) -> DataProcessingService:
    return DataProcessingService(repository=repo)


def get_financial_service(
    repo: DataRepository = Depends(get_repository),
    processor: DataProcessingService = Depends(get_data_processing_service),
    context: ContextService = Depends(get_context_service),
    gemini: GeminiService = Depends(get_gemini_service),
) -> FinancialService:
    return FinancialService(
        repository=repo,
        data_processor=processor,
        context_service=context,
        gemini_service=gemini,
    )


def get_operations_service(
    repo: DataRepository = Depends(get_repository),
) -> OperationsService:
    return OperationsService(repository=repo)


def get_decision_service(
    repo: DataRepository = Depends(get_repository),
    context: ContextService = Depends(get_context_service),
    gemini: GeminiService = Depends(get_gemini_service),
) -> DecisionService:
    return DecisionService(
        repository=repo,
        context_service=context,
        gemini_service=gemini,
    )


def get_research_service(
    repo: DataRepository = Depends(get_repository),
) -> ResearchService:
    return ResearchService(repository=repo)


def get_grants_service(
    repo: DataRepository = Depends(get_repository),
) -> GrantsService:
    return GrantsService(repository=repo)


@lru_cache(maxsize=1)
def get_portfolio_store() -> dict:
    return {}


def get_stock_and_voice_service(
    repo: DataRepository = Depends(get_repository),
    context: ContextService = Depends(get_context_service),
    gemini: GeminiService = Depends(get_gemini_service),
    portfolio_store: dict = Depends(get_portfolio_store),
) -> StockAndVoiceService:
    return StockAndVoiceService(
        repository=repo,
        context_service=context,
        gemini_service=gemini,
        portfolio_store=portfolio_store,
    )


def get_jwt_verifier(settings: Settings = Depends(get_settings)) -> SupabaseJWTVerifier:
    return SupabaseJWTVerifier(settings=settings)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Security(bearer_scheme),
    verifier: SupabaseJWTVerifier = Depends(get_jwt_verifier),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AuthenticationError("Missing or invalid Authorization Bearer header.")
    return verifier.verify_token(credentials.credentials)


def get_authorized_context(
    user: AuthenticatedUser = Depends(get_current_user),
    x_company_id: str | None = Header(default=None, alias="X-Company-ID"),
    company_id: str | None = Query(default=None, description="Optional target organisation UUID."),
    repo: DataRepository = Depends(get_repository),
) -> AuthorizedContext:
    requested_company = (x_company_id or company_id or "").strip() or None
    return resolve_authorized_context(
        user=user,
        requested_company_id=requested_company,
        repository=repo,
    )


def require_permission(permission: Permission) -> Callable[..., AuthorizedContext]:
    """Dependency factory enforcing RBAC permission on verified organisation context."""

    def _checker(auth_ctx: AuthorizedContext = Depends(get_authorized_context)) -> AuthorizedContext:
        enforce_permission(auth_ctx, permission)
        return auth_ctx

    return _checker
