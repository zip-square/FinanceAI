"""Decision Support System and Gemini AI Analysis API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.dependencies import get_decision_service, require_permission
from app.schemas.common import APIResponse
from app.schemas.decision import (
    AIAnalyzeRequest,
    AIAnalyzeResponse,
    DecisionSupportRequest,
    DecisionSupportResponse,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.decision_service import DecisionService

router = APIRouter(tags=["AI & Decision Support"])


@router.post("/decision-support", response_model=DecisionSupportResponse)
def run_decision_support(
    payload: DecisionSupportRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.DECISION_SUPPORT)),
    service: DecisionService = Depends(get_decision_service),
) -> DecisionSupportResponse:
    """Answer a management question with verified evidence, recommendations, risks, and missing data."""
    return service.run_decision_support(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )


@router.post("/ai/analyze", response_model=APIResponse[AIAnalyzeResponse])
def analyze_with_gemini(
    payload: AIAnalyzeRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.AI_ANALYZE)),
    service: DecisionService = Depends(get_decision_service),
) -> APIResponse[AIAnalyzeResponse]:
    """Execute context-engineered Gemini AI analysis for a specific business module."""
    result = service.run_general_analysis(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )
    return APIResponse(data=result)
