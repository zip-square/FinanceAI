"""Shared Pydantic v2 schemas for responses, pagination, health, and intelligence."""

from __future__ import annotations

from datetime import date, datetime, timezone
from enum import Enum
from typing import Any, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, Field

T = TypeVar("T")


class ConfidenceLevel(str, Enum):
    high = "high"
    medium = "medium"
    low = "low"


class PaginationMeta(BaseModel):
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=200)
    total_items: int = Field(ge=0)
    total_pages: int = Field(ge=0)


class PaginatedResponse(BaseModel, Generic[T]):
    success: bool = True
    items: list[T]
    pagination: PaginationMeta


class APIResponse(BaseModel, Generic[T]):
    success: bool = True
    data: T
    message: str | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class HealthComponentStatus(BaseModel):
    status: str
    configured: bool
    detail: str | None = None


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    timestamp: datetime
    database: HealthComponentStatus
    ai: HealthComponentStatus


class EconomicIndicatorCreate(BaseModel):
    indicator_name: str = Field(min_length=2, max_length=200)
    category: str = Field(min_length=2, max_length=100)
    country: str = Field(min_length=2, max_length=100)
    period_date: date
    value: float
    unit: str = Field(min_length=1, max_length=50)
    source_name: str = Field(min_length=2, max_length=200)
    source_url: str | None = Field(default=None, max_length=500)
    is_sample_data: bool = False


class EconomicIndicatorRecord(EconomicIndicatorCreate):
    id: UUID | str
    company_id: UUID | str | None = None
    retrieved_at: datetime


class EconomicIndicatorsResponse(BaseModel):
    indicators: list[EconomicIndicatorRecord]
    total: int
    data_notice: str
    missing_information: list[str] = Field(default_factory=list)


class ResearchUpdateCreate(BaseModel):
    title: str = Field(min_length=3, max_length=300)
    category: str = Field(min_length=2, max_length=100)
    summary: str = Field(min_length=10, max_length=4000)
    relevance_to_garments: str = Field(default="", max_length=2000)
    source_name: str = Field(min_length=2, max_length=200)
    source_url: str = Field(min_length=5, max_length=500)
    published_at: date
    tags: list[str] = Field(default_factory=list)
    is_sample_data: bool = False


class ResearchUpdateRecord(ResearchUpdateCreate):
    id: UUID | str
    retrieved_at: datetime


class ResearchUpdatesResponse(BaseModel):
    updates: list[ResearchUpdateRecord]
    total: int
    data_notice: str
    missing_information: list[str] = Field(default_factory=list)


class GrantOpportunityCreate(BaseModel):
    grant_name: str = Field(min_length=3, max_length=300)
    funding_organisation: str = Field(min_length=2, max_length=200)
    eligibility: str = Field(min_length=5, max_length=2000)
    sector: str = Field(min_length=2, max_length=120)
    geographic_restrictions: str = Field(min_length=2, max_length=300)
    funding_amount: str = Field(min_length=1, max_length=150)
    application_deadline: date | None = None
    official_source_url: str = Field(min_length=5, max_length=500)
    application_status: str = Field(default="open", max_length=50)
    is_sample_data: bool = False


class GrantOpportunityRecord(GrantOpportunityCreate):
    id: UUID | str
    match_reason: str | None = None
    retrieved_at: datetime


class GrantsResponse(BaseModel):
    grants: list[GrantOpportunityRecord]
    total: int
    explanation: str
    data_notice: str


class DashboardResponse(BaseModel):
    company_id: str
    company_name: str
    financial_overview: dict[str, Any]
    cross_border_overview: dict[str, Any]
    operations_overview: dict[str, Any]
    recent_alerts: list[str]
    recent_reports_count: int
    generated_at: datetime
