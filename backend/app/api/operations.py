"""Operations Intelligence API routes (turnaround, time boxing, hygiene, worker feedback)."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_operations_service, require_permission
from app.schemas.common import APIResponse
from app.schemas.operations import (
    HygieneInspectionInput,
    OperationsOverviewResponse,
    TimeBoxTaskInput,
    TurnaroundRecordInput,
    TurnaroundSummaryResponse,
    WorkerFeedbackInput,
    WorkerFeedbackPublicRecord,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.operations_service import OperationsService

router = APIRouter(prefix="/operations", tags=["Operations Intelligence"])


@router.get("", response_model=APIResponse[OperationsOverviewResponse])
def get_operations_metrics(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.OPERATIONS_READ)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[OperationsOverviewResponse]:
    """Retrieve aggregated operations performance, turnaround, hygiene, time-boxing, and worker trends."""
    result = service.get_operations_overview(
        auth_ctx.company_id, start_date=start_date, end_date=end_date
    )
    return APIResponse(data=result)


@router.get("/turnaround", response_model=APIResponse[TurnaroundSummaryResponse])
def get_turnaround_analysis(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.OPERATIONS_READ)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[TurnaroundSummaryResponse]:
    """Retrieve 24-hour turnaround SLA compliance and order delay breakdown."""
    result = service.get_turnaround_analysis(
        auth_ctx.company_id, start_date=start_date, end_date=end_date
    )
    return APIResponse(data=result)


@router.post("/turnaround", response_model=APIResponse[dict[str, Any]], status_code=201)
def create_turnaround_records(
    records: list[TurnaroundRecordInput],
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.OPERATIONS_WRITE)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[dict[str, Any]]:
    """Record production turnaround orders for 24-hour SLA monitoring."""
    saved = service.add_turnaround_records(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        records=records,
    )
    return APIResponse(data={"inserted_count": len(saved)})


@router.post("/time-box", response_model=APIResponse[dict[str, Any]], status_code=201)
def create_time_box_task(
    task: TimeBoxTaskInput,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.OPERATIONS_WRITE)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[dict[str, Any]]:
    """Create a time-boxed operational task."""
    saved = service.add_time_box_task(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        task=task,
    )
    return APIResponse(data=saved)


@router.post("/hygiene", response_model=APIResponse[dict[str, Any]], status_code=201)
def create_hygiene_inspection(
    inspection: HygieneInspectionInput,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.OPERATIONS_WRITE)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[dict[str, Any]]:
    """Record a structured factory hygiene and cleanliness inspection."""
    saved = service.add_hygiene_inspection(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        inspection=inspection,
    )
    return APIResponse(data=saved)


@router.post("/worker-feedback", response_model=APIResponse[WorkerFeedbackPublicRecord], status_code=201)
def submit_worker_feedback(
    feedback: WorkerFeedbackInput,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.WORKER_FEEDBACK_SUBMIT)),
    service: OperationsService = Depends(get_operations_service),
) -> APIResponse[WorkerFeedbackPublicRecord]:
    """Submit privacy-preserving worker satisfaction feedback."""
    record = service.submit_worker_feedback(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        feedback=feedback,
    )
    return APIResponse(data=record, message="Worker feedback recorded securely.")
