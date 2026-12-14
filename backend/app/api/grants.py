"""Grants and Funding Intelligence API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_grants_service, require_permission
from app.schemas.common import (
    APIResponse,
    GrantOpportunityCreate,
    GrantOpportunityRecord,
    GrantsResponse,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.grants_service import GrantsService

router = APIRouter(prefix="/grants", tags=["Grants Intelligence"])


@router.get("", response_model=APIResponse[GrantsResponse])
def list_grants(
    sector: str | None = Query(default=None),
    country: str | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_READ)),
    service: GrantsService = Depends(get_grants_service),
) -> APIResponse[GrantsResponse]:
    """List verified grant opportunities aligned with the organisation's sector and geography."""
    result = service.get_matching_grants(
        company_id=auth_ctx.company_id, sector=sector, country=country
    )
    return APIResponse(data=result)


@router.post("", response_model=APIResponse[GrantOpportunityRecord], status_code=201)
def create_grant_opportunity(
    payload: GrantOpportunityCreate,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_WRITE)),
    service: GrantsService = Depends(get_grants_service),
) -> APIResponse[GrantOpportunityRecord]:
    """Import a verified grant opportunity with official source URL."""
    record = service.import_grant(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        item=payload,
    )
    return APIResponse(data=record)
