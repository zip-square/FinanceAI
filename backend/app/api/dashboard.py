"""Dashboard metrics API endpoint."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends

from app.database.repositories import DataRepository
from app.dependencies import (
    get_current_user,
    get_operations_service,
    get_repository,
    require_permission,
)
from app.schemas.common import APIResponse, DashboardResponse
from app.security.authentication import AuthenticatedUser
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.operations_service import OperationsService
from app.utils.calculations import calculate_cross_border_analysis, calculate_financial_metrics

router = APIRouter(tags=["Dashboard"])


@router.get("/auth/me", response_model=APIResponse[dict[str, Any]])
def get_authenticated_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[dict[str, Any]]:
    """Return the verified user identity and database-backed organisation memberships."""
    memberships = repo.list_user_memberships(
        user.user_id,
        access_token=user.access_token or None,
    )
    enriched: list[dict[str, Any]] = []
    for m in memberships:
        cid = str(m["company_id"])
        comp = repo.get_company(cid, access_token=user.access_token or None)
        enriched.append(
            {
                "company_id": cid,
                "company_name": comp.get("name") if comp else cid,
                "role": m.get("role"),
            }
        )
    active = enriched[0] if enriched else None
    return APIResponse(
        data={
            "user_id": user.user_id,
            "email": user.email,
            "memberships": enriched,
            "active_company_id": active["company_id"] if active else None,
            "active_role": active["role"] if active else None,
        }
    )


@router.get("/dashboard", response_model=APIResponse[DashboardResponse])
def get_dashboard(
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.DASHBOARD_READ)),
    repo: DataRepository = Depends(get_repository),
    ops_service: OperationsService = Depends(get_operations_service),
) -> APIResponse[DashboardResponse]:
    """Return aggregated financial, cross-border, and operational intelligence for the active organisation."""
    company_id = auth_ctx.company_id
    company = repo.get_company(company_id) or {"name": "Garment Connect Organisation"}

    txs = repo.list_financial_transactions(company_id)
    fin_metrics = calculate_financial_metrics(txs)

    cb_rows = repo.list_cross_border_movements(company_id)
    indicators = repo.list_economic_indicators(company_id=company_id)
    cb_summary = calculate_cross_border_analysis(
        company_id=company_id,
        movements=cb_rows,
        verified_indicators=indicators,
    )

    ops_overview = ops_service.get_operations_overview(company_id)
    reports = repo.list_ai_reports(company_id, limit=20)

    alerts = [f"[{r.severity.upper()}] {r.indicator}: {r.evidence}" for r in fin_metrics.risk_indicators]
    alerts.extend(ops_overview.bottlenecks)

    payload = DashboardResponse(
        company_id=company_id,
        company_name=str(company.get("name", "Garment Connect Organisation")),
        financial_overview={
            "total_incoming": fin_metrics.total_incoming,
            "total_outgoing": fin_metrics.total_outgoing,
            "net_cash_flow": fin_metrics.net_cash_flow,
            "transaction_count": fin_metrics.transaction_count,
            "delayed_transactions_count": fin_metrics.delayed_transactions_count,
            "weekly_count": len(fin_metrics.weekly_summaries),
        },
        cross_border_overview={
            "total_movements": cb_summary.total_movements,
            "total_volume": cb_summary.total_volume,
            "top_destination": (
                cb_summary.top_destination_countries[0].country
                if cb_summary.top_destination_countries
                else None
            ),
        },
        operations_overview={
            "total_orders": ops_overview.turnaround_summary.total_orders,
            "sla_compliance_rate_pct": ops_overview.turnaround_summary.sla_compliance_rate_pct,
            "delayed_orders_count": ops_overview.turnaround_summary.delayed_orders_count,
            "hygiene_compliance_rate_pct": ops_overview.hygiene_summary.compliance_rate_pct,
            "worker_satisfaction_avg": ops_overview.worker_satisfaction_summary.average_satisfaction_score,
        },
        recent_alerts=alerts,
        recent_reports_count=len(reports),
        generated_at=datetime.now(timezone.utc),
    )
    return APIResponse(data=payload)
