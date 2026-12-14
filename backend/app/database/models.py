"""Typed database table constants and internal record models."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from typing import Any


class Tables:
    COMPANIES = "companies"
    COMPANY_MEMBERS = "company_members"
    FINANCIAL_TRANSACTIONS = "financial_transactions"
    WEEKLY_FINANCIAL_SUMMARIES = "weekly_financial_summaries"
    UPLOADED_DATASETS = "uploaded_datasets"
    CROSS_BORDER_MOVEMENTS = "cross_border_movements"
    OPERATIONAL_RECORDS = "operational_records"
    TURNAROUND_RECORDS = "turnaround_records"
    TIME_BOX_TASKS = "time_box_tasks"
    HYGIENE_INSPECTIONS = "hygiene_inspections"
    WORKER_FEEDBACK = "worker_feedback"
    AI_ANALYSIS_REPORTS = "ai_analysis_reports"
    DECISION_RECOMMENDATIONS = "decision_recommendations"
    ECONOMIC_INDICATORS = "economic_indicators"
    RESEARCH_UPDATES = "research_updates"
    GRANT_OPPORTUNITIES = "grant_opportunities"
    AUDIT_LOGS = "audit_logs"

    ALL = (
        COMPANIES,
        COMPANY_MEMBERS,
        FINANCIAL_TRANSACTIONS,
        WEEKLY_FINANCIAL_SUMMARIES,
        UPLOADED_DATASETS,
        CROSS_BORDER_MOVEMENTS,
        OPERATIONAL_RECORDS,
        TURNAROUND_RECORDS,
        TIME_BOX_TASKS,
        HYGIENE_INSPECTIONS,
        WORKER_FEEDBACK,
        AI_ANALYSIS_REPORTS,
        DECISION_RECOMMENDATIONS,
        ECONOMIC_INDICATORS,
        RESEARCH_UPDATES,
        GRANT_OPPORTUNITIES,
        AUDIT_LOGS,
    )


@dataclass(slots=True)
class CompanyProfile:
    id: str
    name: str
    industry_sector: str = "garment_textile"
    country: str = "India"
    base_currency: str = "USD"
    company_size: str = "sme"
    objectives: list[str] = field(default_factory=list)
    profile_metadata: dict[str, Any] = field(default_factory=dict)
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass(slots=True)
class CompanyMembership:
    id: str
    company_id: str
    user_id: str
    role: str
    email: str | None = None
    is_active: bool = True
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


@dataclass(slots=True)
class DatabaseHealth:
    connected: bool
    configured: bool
    mode: str
    detail: str
