"""Decision Support System and Gemini AI analysis Pydantic v2 schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ConfidenceLevel


class RecommendationItem(BaseModel):
    problem: str
    supporting_evidence: list[str] = Field(default_factory=list)
    suggested_action: str
    expected_outcome: str
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    risks_and_limitations: list[str] = Field(default_factory=list)


class DecisionSupportRequest(BaseModel):
    query: str = Field(min_length=5, max_length=3000)
    domain_hint: Literal["auto", "financial", "operations", "cross_border", "grants", "general"] = "auto"
    start_date: date | None = None
    end_date: date | None = None
    save_report: bool = True


class DecisionSupportResponse(BaseModel):
    summary: str
    findings: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    recommendations: list[RecommendationItem] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium
    domain_analyzed: str = "general"
    report_id: str | None = None
    management_authority_note: str = (
        "Advisory intelligence only. Management retains final decision-making authority."
    )
    generated_at: datetime | None = None


class AIAnalyzeRequest(BaseModel):
    module: Literal["financial", "operations", "cross_border", "research", "general"] = "general"
    prompt: str = Field(min_length=5, max_length=3000)
    start_date: date | None = None
    end_date: date | None = None
    save_report: bool = False


class AIAnalyzeResponse(BaseModel):
    module: str
    summary: str
    key_insights: list[str] = Field(default_factory=list)
    supporting_facts: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium
    model_used: str
    token_usage: dict[str, int] = Field(default_factory=dict)
    report_id: str | None = None
    context_summary: dict[str, Any] = Field(default_factory=dict)
