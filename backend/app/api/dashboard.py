"""Dashboard metrics API endpoint."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal
import uuid

from fastapi import APIRouter, Depends
import httpx
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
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
from app.utils.error_handlers import AppError, NotFoundError

router = APIRouter(tags=["Dashboard"])


class RegisterUserRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=128)
    company_name: str | None = Field(default=None, max_length=150)


@router.post("/auth/register", response_model=APIResponse[dict[str, Any]], status_code=201)
def register_user_account(
    payload: RegisterUserRequest,
    settings: Settings = Depends(get_settings),
) -> APIResponse[dict[str, Any]]:
    """Create a confirmed user account via Auth Admin API (bypasses free-tier SMTP rate limits) and return session."""
    supa_url = (settings.SUPABASE_URL or "").strip().rstrip("/")
    service_key = settings.SUPABASE_SERVICE_ROLE_KEY.get_secret_value() if settings.SUPABASE_SERVICE_ROLE_KEY else ""
    anon_key = settings.SUPABASE_ANON_KEY.get_secret_value() if settings.SUPABASE_ANON_KEY else ""

    if not supa_url or not service_key or not anon_key:
        raise AppError(
            "Registration service is not configured on the server.",
            status_code=503,
            error_code="AUTH_UNAVAILABLE",
        )

    clean_email = str(payload.email).strip().lower()
    user_meta = {
        "full_name": payload.full_name.strip(),
        "company_name": (payload.company_name or "").strip() or None,
    }

    try:
        with httpx.Client(timeout=12.0) as client:
            create_resp = client.post(
                f"{supa_url}/auth/v1/admin/users",
                headers={
                    "apikey": service_key,
                    "Authorization": f"Bearer {service_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "email": clean_email,
                    "password": payload.password,
                    "email_confirm": True,
                    "user_metadata": user_meta,
                },
            )
            if create_resp.status_code >= 400:
                body = create_resp.json() if create_resp.content else {}
                raw_msg = str(body.get("msg") or body.get("message") or body.get("error_description") or "").lower()
                if "already" in raw_msg or "exists" in raw_msg or create_resp.status_code == 422:
                    raise AppError(
                        "An account with this email already exists. Please sign in instead.",
                        status_code=409,
                        error_code="EMAIL_EXISTS",
                    )
                raise AppError(
                    "Unable to create account right now. Please try again.",
                    status_code=400,
                    error_code="REGISTRATION_FAILED",
                )

            token_resp = client.post(
                f"{supa_url}/auth/v1/token?grant_type=password",
                headers={
                    "apikey": anon_key,
                    "Content-Type": "application/json",
                },
                json={"email": clean_email, "password": payload.password},
            )
            if token_resp.status_code >= 400:
                raise AppError(
                    "Account created. Please sign in with your email and password.",
                    status_code=200,
                    error_code="SIGNIN_REQUIRED",
                )
            token_data = token_resp.json()
            return APIResponse(
                data={
                    "access_token": token_data.get("access_token"),
                    "refresh_token": token_data.get("refresh_token", ""),
                    "user": token_data.get("user") or {},
                }
            )
    except AppError:
        raise
    except Exception:
        raise AppError(
            "Unable to reach authentication service. Please try again.",
            status_code=502,
            error_code="AUTH_SERVICE_ERROR",
        )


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


class BootstrapOrgRequest(BaseModel):
    company_name: str = Field(default="Garment Connect Factory", min_length=2, max_length=150)
    country: str = Field(default="India", min_length=2, max_length=100)
    base_currency: str = Field(default="USD", min_length=3, max_length=10)


@router.post("/auth/bootstrap-org", response_model=APIResponse[dict[str, Any]], status_code=201)
def bootstrap_organisation(
    payload: BootstrapOrgRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[dict[str, Any]]:
    """Create an initial organisation and owner membership for a newly authenticated user."""
    existing = repo.list_user_memberships(user.user_id)
    if existing:
        cid = str(existing[0]["company_id"])
        comp = repo.get_company(cid)
        return APIResponse(
            data={
                "company_id": cid,
                "company_name": comp.get("name") if comp else cid,
                "role": existing[0].get("role"),
                "created": False,
            }
        )

    import uuid

    company_id = str(uuid.uuid4())
    company = repo.upsert_company(
        {
            "id": company_id,
            "name": payload.company_name.strip(),
            "industry_sector": "garment_textile",
            "country": payload.country.strip(),
            "base_currency": payload.base_currency.strip().upper(),
        }
    )
    repo.add_company_member(
        {
            "company_id": company_id,
            "user_id": user.user_id,
            "email": user.email,
            "role": "owner",
            "is_active": True,
        }
    )
    repo.log_audit(
        user_id=user.user_id,
        company_id=company_id,
        action="organisation_bootstrapped",
        resource_type="companies",
        resource_id=company_id,
    )
    return APIResponse(
        data={
            "company_id": company_id,
            "company_name": company.get("name", payload.company_name),
            "role": "owner",
            "created": True,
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


def _format_member_row(r: dict[str, Any]) -> dict[str, Any]:
    email = str(r.get("email") or f"{r.get('user_id')}@member.local")
    role_raw = str(r.get("role") or "viewer").lower()
    display_role = "Admin" if role_raw in {"owner", "admin"} else role_raw.title()
    return {
        "id": str(r.get("id") or r.get("user_id")),
        "user_id": str(r.get("user_id")),
        "name": (email.split("@")[0]).replace(".", " ").title(),
        "email": email,
        "role": display_role,
        "backend_role": role_raw,
        "department": "Garment Operations & Finance",
        "status": "Active" if r.get("is_active", True) else "Inactive",
        "joinedDate": str(r.get("created_at") or "")[:10] or "—",
        "lastActive": "Verified Member",
    }


def _to_backend_role(role_str: str) -> str:
    norm = role_str.strip().lower()
    if norm in {"owner", "admin", "manager", "analyst", "viewer", "worker"}:
        return norm
    return "viewer"


class AdminMemberCreateRequest(BaseModel):
    name: str | None = Field(default=None, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    role: str = Field(default="Analyst", max_length=40)
    status: Literal["Active", "Inactive"] = "Active"


class AdminMemberUpdateRequest(BaseModel):
    role: str | None = Field(default=None, max_length=40)
    status: Literal["Active", "Inactive"] | None = None
    email: str | None = Field(default=None, max_length=200)


@router.get("/users", response_model=APIResponse[list[dict[str, Any]]])
def list_organisation_users(
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.ADMIN_USERS)),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[list[dict[str, Any]]]:
    """Admin-only: list all members in the active organisation."""
    rows = repo.list_company_members(
        auth_ctx.company_id,
        access_token=auth_ctx.user.access_token or None,
    )
    return APIResponse(data=[_format_member_row(r) for r in rows])


@router.post("/users", response_model=APIResponse[dict[str, Any]], status_code=201)
def add_organisation_user(
    payload: AdminMemberCreateRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.ADMIN_USERS)),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[dict[str, Any]]:
    """Admin-only: add a member and assign their role in the active organisation."""
    backend_role = _to_backend_role(payload.role)
    created = repo.add_company_member(
        {
            "company_id": auth_ctx.company_id,
            "user_id": str(uuid.uuid4()),
            "email": payload.email.strip().lower(),
            "role": backend_role,
            "is_active": payload.status == "Active",
        }
    )
    repo.log_audit(
        user_id=auth_ctx.user.user_id,
        company_id=auth_ctx.company_id,
        action="admin_member_added",
        resource_type="company_members",
        resource_id=str(created.get("id")),
        details={"email": payload.email, "role": backend_role},
    )
    formatted = _format_member_row(created)
    if payload.name:
        formatted["name"] = payload.name.strip()
    return APIResponse(data=formatted)


@router.put("/users/{member_id}", response_model=APIResponse[dict[str, Any]])
def update_organisation_user(
    member_id: str,
    payload: AdminMemberUpdateRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.ADMIN_USERS)),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[dict[str, Any]]:
    """Admin-only: update a member's role or active status."""
    existing = repo.list_company_members(auth_ctx.company_id)
    target = next(
        (m for m in existing if str(m.get("id")) == member_id or str(m.get("user_id")) == member_id),
        None,
    )
    if not target:
        raise NotFoundError("Organisation member not found.")

    if str(target.get("user_id")) == auth_ctx.user.user_id and payload.role is not None:
        if _to_backend_role(payload.role) not in {"owner", "admin"}:
            raise AppError("Admins cannot demote their own admin role.", status_code=400)

    updates: dict[str, Any] = {}
    if payload.role is not None:
        updates["role"] = _to_backend_role(payload.role)
    if payload.status is not None:
        updates["is_active"] = payload.status == "Active"
    if payload.email is not None:
        updates["email"] = payload.email.strip().lower()

    updated = repo.update_company_member(auth_ctx.company_id, member_id, updates)
    if not updated:
        raise NotFoundError("Organisation member not found.")
    repo.log_audit(
        user_id=auth_ctx.user.user_id,
        company_id=auth_ctx.company_id,
        action="admin_member_updated",
        resource_type="company_members",
        resource_id=member_id,
        details=updates,
    )
    return APIResponse(data=_format_member_row(updated))


@router.delete("/users/{member_id}", response_model=APIResponse[dict[str, Any]])
def remove_organisation_user(
    member_id: str,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.ADMIN_USERS)),
    repo: DataRepository = Depends(get_repository),
) -> APIResponse[dict[str, Any]]:
    """Admin-only: remove a member from the active organisation."""
    existing = repo.list_company_members(auth_ctx.company_id)
    target = next(
        (m for m in existing if str(m.get("id")) == member_id or str(m.get("user_id")) == member_id),
        None,
    )
    if not target:
        raise NotFoundError("Organisation member not found.")
    if str(target.get("user_id")) == auth_ctx.user.user_id:
        raise AppError("Admins cannot remove their own active membership.", status_code=400)

    deleted = repo.delete_company_member(auth_ctx.company_id, member_id)
    if not deleted:
        raise NotFoundError("Organisation member not found.")
    repo.log_audit(
        user_id=auth_ctx.user.user_id,
        company_id=auth_ctx.company_id,
        action="admin_member_deleted",
        resource_type="company_members",
        resource_id=member_id,
    )
    return APIResponse(data={"deletedId": member_id})
