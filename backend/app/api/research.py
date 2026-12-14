"""Technology Research Updates and Economic Indicators API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_research_service, require_permission
from app.schemas.common import (
    APIResponse,
    EconomicIndicatorCreate,
    EconomicIndicatorRecord,
    EconomicIndicatorsResponse,
    ResearchUpdateCreate,
    ResearchUpdateRecord,
    ResearchUpdatesResponse,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.research_service import ResearchService

router = APIRouter(tags=["Research & Economic Intelligence"])


@router.get("/research/updates", response_model=APIResponse[ResearchUpdatesResponse])
def list_research_updates(
    category: str | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_READ)),
    service: ResearchService = Depends(get_research_service),
) -> APIResponse[ResearchUpdatesResponse]:
    """List verified textile technology, sustainability, and product development updates."""
    result = service.get_research_updates(company_id=auth_ctx.company_id, category=category)
    return APIResponse(data=result)


@router.post("/research/updates", response_model=APIResponse[ResearchUpdateRecord], status_code=201)
def create_research_update(
    payload: ResearchUpdateCreate,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_WRITE)),
    service: ResearchService = Depends(get_research_service),
) -> APIResponse[ResearchUpdateRecord]:
    """Import a verified research update with source URL and publication date."""
    record = service.import_research_update(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        item=payload,
    )
    return APIResponse(data=record)


@router.get("/economic-indicators", response_model=APIResponse[EconomicIndicatorsResponse])
def list_economic_indicators(
    country: str | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_READ)),
    service: ResearchService = Depends(get_research_service),
) -> APIResponse[EconomicIndicatorsResponse]:
    """List verified economic and FX indicators with source metadata and retrieval timestamps."""
    result = service.get_economic_indicators(company_id=auth_ctx.company_id, country=country)
    return APIResponse(data=result)


@router.post("/economic-indicators", response_model=APIResponse[EconomicIndicatorRecord], status_code=201)
def create_economic_indicator(
    payload: EconomicIndicatorCreate,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_WRITE)),
    service: ResearchService = Depends(get_research_service),
) -> APIResponse[EconomicIndicatorRecord]:
    """Import a verified economic or exchange-rate indicator."""
    record = service.import_economic_indicator(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        item=payload,
    )
    return APIResponse(data=record)
