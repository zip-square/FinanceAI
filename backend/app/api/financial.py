"""Financial Intelligence and Cross-Border Movement API routes."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile

from app.config import Settings, get_settings
from app.dependencies import get_financial_service, require_permission
from app.schemas.common import APIResponse
from app.schemas.financial import (
    CrossBorderAnalysisResponse,
    FinancialAnalyzeRequest,
    FinancialAnalyzeResponse,
    FinancialUploadResponse,
    WeeklyFinancialResponse,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.data_processing import DatasetKind
from app.services.financial_service import FinancialService
from app.utils.file_validation import read_and_validate_upload

router = APIRouter(prefix="/financial", tags=["Financial Intelligence"])


@router.post("/upload", response_model=APIResponse[FinancialUploadResponse])
async def upload_financial_dataset(
    file: UploadFile = File(...),
    dataset_type: DatasetKind = Form(default="financial_transactions"),
    is_sample_data: bool = Form(default=False),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_UPLOAD)),
    service: FinancialService = Depends(get_financial_service),
    settings: Settings = Depends(get_settings),
) -> APIResponse[FinancialUploadResponse]:
    """Upload and process a CSV or XLSX dataset (financial transactions or cross-border movements)."""
    filename, file_format, content, file_sha256 = await read_and_validate_upload(
        file, max_size_bytes=settings.max_upload_bytes
    )
    result = service.process_upload(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        filename=filename,
        file_format=file_format,
        content=content,
        file_sha256=file_sha256,
        dataset_type=dataset_type,
        is_sample_data=is_sample_data,
    )
    return APIResponse(data=result, message="Dataset processed successfully.")


@router.get("/weekly", response_model=APIResponse[WeeklyFinancialResponse])
def get_weekly_financial_summary(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_READ)),
    service: FinancialService = Depends(get_financial_service),
) -> APIResponse[WeeklyFinancialResponse]:
    """Retrieve weekly financial aggregation, cash flow trends, supplier delays, and risk indicators."""
    result = service.get_weekly_summary(
        auth_ctx.company_id,
        start_date=start_date,
        end_date=end_date,
        page=page,
        page_size=page_size,
    )
    return APIResponse(data=result)


@router.post("/analyze", response_model=APIResponse[FinancialAnalyzeResponse])
def analyze_financial_intelligence(
    payload: FinancialAnalyzeRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_ANALYZE)),
    service: FinancialService = Depends(get_financial_service),
) -> APIResponse[FinancialAnalyzeResponse]:
    """Run deterministic financial calculations and interpret them using Gemini AI."""
    result = service.analyze_with_ai(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )
    return APIResponse(data=result)


@router.get("/cross-border", response_model=APIResponse[CrossBorderAnalysisResponse])
def get_cross_border_movements(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_READ)),
    service: FinancialService = Depends(get_financial_service),
) -> APIResponse[CrossBorderAnalysisResponse]:
    """Retrieve cross-border fund movement analytics, top destinations, and FX comparisons."""
    result = service.get_cross_border_analysis(
        auth_ctx.company_id,
        start_date=start_date,
        end_date=end_date,
    )
    return APIResponse(data=result)
