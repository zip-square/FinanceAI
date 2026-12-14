"""Operations intelligence Pydantic v2 schemas (turnaround, time-boxing, hygiene, worker satisfaction)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class TurnaroundRecordInput(BaseModel):
    order_id: str = Field(min_length=1, max_length=120)
    department: str = Field(min_length=2, max_length=100)
    order_created_at: datetime
    processing_started_at: datetime | None = None
    expected_completion_at: datetime
    actual_completion_at: datetime | None = None
    status: str = Field(default="in_progress", max_length=50)
    sla_hours: float = Field(default=24.0, gt=0, le=720)


class TurnaroundRecordAnalysis(BaseModel):
    order_id: str
    department: str
    turnaround_hours: float | None = None
    expected_hours: float
    delay_hours: float | None = None
    exceeded_deadline: bool
    exceeded_24h_sla: bool
    status: str


class TurnaroundSummaryResponse(BaseModel):
    company_id: str
    total_orders: int
    completed_orders: int
    within_24h_count: int
    sla_compliance_rate_pct: float
    delayed_orders_count: int
    average_turnaround_hours: float | None = None
    average_delay_hours: float | None = None
    department_breakdown: dict[str, dict[str, Any]]
    delayed_orders: list[TurnaroundRecordAnalysis]
    records: list[TurnaroundRecordAnalysis]


class TimeBoxTaskInput(BaseModel):
    task_name: str = Field(min_length=2, max_length=200)
    assigned_team: str = Field(min_length=2, max_length=100)
    start_time: datetime
    deadline: datetime
    estimated_duration_minutes: int = Field(gt=0, le=10080)
    actual_duration_minutes: int | None = Field(default=None, ge=0, le=20160)
    completion_status: Literal["pending", "in_progress", "completed", "delayed"] = "pending"


class TimeBoxSummary(BaseModel):
    total_tasks: int
    completed_tasks: int
    delayed_tasks: int
    completion_rate_pct: float
    average_duration_variance_minutes: float | None = None
    team_summary: dict[str, dict[str, Any]]


class HygieneInspectionInput(BaseModel):
    inspection_date: date
    factory_area: str = Field(min_length=2, max_length=120)
    cleanliness_status: Literal["pass", "warning", "fail"]
    hygiene_score: float = Field(ge=0, le=100)
    hygiene_checklist: dict[str, bool] = Field(default_factory=dict)
    inspection_result: str = Field(min_length=2, max_length=500)
    corrective_action: str | None = Field(default=None, max_length=1000)
    responsible_team: str = Field(min_length=2, max_length=100)


class HygieneComplianceSummary(BaseModel):
    total_inspections: int
    pass_count: int
    warning_count: int
    fail_count: int
    compliance_rate_pct: float
    average_hygiene_score: float | None = None
    areas_requiring_action: list[dict[str, Any]]


class WorkerFeedbackInput(BaseModel):
    feedback_date: date
    department: str = Field(min_length=2, max_length=100)
    satisfaction_score: float = Field(ge=1.0, le=5.0)
    feedback_category: str = Field(min_length=2, max_length=100)
    comments: str | None = Field(default=None, max_length=2000)
    follow_up_status: Literal["open", "in_review", "resolved"] = "open"
    is_anonymous: bool = True


class WorkerFeedbackPublicRecord(BaseModel):
    id: str
    feedback_date: date
    department: str
    satisfaction_score: float
    feedback_category: str
    follow_up_status: str
    comments: str | None = None


class WorkerSatisfactionSummary(BaseModel):
    total_responses: int
    average_satisfaction_score: float | None = None
    department_averages: dict[str, float]
    category_counts: dict[str, int]
    open_follow_ups: int
    privacy_notice: str


class OperationsOverviewResponse(BaseModel):
    company_id: str
    period_start: date | None = None
    period_end: date | None = None
    turnaround_summary: TurnaroundSummaryResponse
    time_box_summary: TimeBoxSummary
    hygiene_summary: HygieneComplianceSummary
    worker_satisfaction_summary: WorkerSatisfactionSummary
    bottlenecks: list[str]
    generated_at: datetime
