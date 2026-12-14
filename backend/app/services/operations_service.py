"""Operations Intelligence service for 24h turnaround, time boxing, hygiene, and worker satisfaction."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from app.database.repositories import DataRepository
from app.schemas.operations import (
    HygieneInspectionInput,
    OperationsOverviewResponse,
    TimeBoxTaskInput,
    TurnaroundRecordInput,
    TurnaroundSummaryResponse,
    WorkerFeedbackInput,
    WorkerFeedbackPublicRecord,
)
from app.utils.calculations import (
    calculate_hygiene_summary,
    calculate_time_box_summary,
    calculate_turnaround_summary,
    calculate_worker_satisfaction_summary,
)


class OperationsService:
    """Computes verified operations intelligence and protects worker feedback privacy."""

    def __init__(self, repository: DataRepository) -> None:
        self._repo = repository

    def get_turnaround_analysis(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> TurnaroundSummaryResponse:
        records = self._repo.list_turnaround_records(
            company_id, start_date=start_date, end_date=end_date
        )
        return calculate_turnaround_summary(company_id, records)

    def add_turnaround_records(
        self,
        *,
        company_id: str,
        user_id: str,
        records: list[TurnaroundRecordInput],
    ) -> list[dict[str, Any]]:
        payloads = [r.model_dump(mode="json") for r in records]
        saved = self._repo.save_turnaround_records(company_id, payloads)
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="turnaround_records_created",
            resource_type="turnaround_records",
            details={"count": len(saved)},
        )
        return saved

    def add_time_box_task(
        self,
        *,
        company_id: str,
        user_id: str,
        task: TimeBoxTaskInput,
    ) -> dict[str, Any]:
        saved = self._repo.save_time_box_task(company_id, task.model_dump(mode="json"))
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="time_box_task_created",
            resource_type="time_box_tasks",
            resource_id=str(saved.get("id")),
        )
        return saved

    def add_hygiene_inspection(
        self,
        *,
        company_id: str,
        user_id: str,
        inspection: HygieneInspectionInput,
    ) -> dict[str, Any]:
        saved = self._repo.save_hygiene_inspection(company_id, inspection.model_dump(mode="json"))
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="hygiene_inspection_recorded",
            resource_type="hygiene_inspections",
            resource_id=str(saved.get("id")),
        )
        return saved

    def submit_worker_feedback(
        self,
        *,
        company_id: str,
        user_id: str,
        feedback: WorkerFeedbackInput,
    ) -> WorkerFeedbackPublicRecord:
        payload = feedback.model_dump(mode="json")
        # Never store user_id on anonymous submissions to preserve worker anonymity
        payload["submitted_by_user_id"] = None if feedback.is_anonymous else user_id
        saved = self._repo.save_worker_feedback(company_id, payload)
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="worker_feedback_submitted",
            resource_type="worker_feedback",
            resource_id=str(saved.get("id")),
            details={"department": feedback.department, "is_anonymous": feedback.is_anonymous},
        )
        return WorkerFeedbackPublicRecord(
            id=str(saved["id"]),
            feedback_date=feedback.feedback_date,
            department=feedback.department,
            satisfaction_score=feedback.satisfaction_score,
            feedback_category=feedback.feedback_category,
            follow_up_status=feedback.follow_up_status,
            comments=None,  # Redacted on general receipt; only aggregated/authorized views see comments
        )

    def get_operations_overview(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> OperationsOverviewResponse:
        turnaround_rows = self._repo.list_turnaround_records(
            company_id, start_date=start_date, end_date=end_date
        )
        tasks = self._repo.list_time_box_tasks(company_id)
        hygiene_rows = self._repo.list_hygiene_inspections(
            company_id, start_date=start_date, end_date=end_date
        )
        feedback_rows = self._repo.list_worker_feedback(
            company_id, start_date=start_date, end_date=end_date
        )

        turnaround_summary = calculate_turnaround_summary(company_id, turnaround_rows)
        time_box_summary = calculate_time_box_summary(tasks)
        hygiene_summary = calculate_hygiene_summary(hygiene_rows)
        satisfaction_summary = calculate_worker_satisfaction_summary(feedback_rows)

        bottlenecks: list[str] = []
        if turnaround_summary.delayed_orders_count > 0:
            bottlenecks.append(
                f"{turnaround_summary.delayed_orders_count} order(s) exceeded deadline or 24-hour SLA "
                f"(SLA compliance {turnaround_summary.sla_compliance_rate_pct}%)."
            )
        if time_box_summary.delayed_tasks > 0:
            bottlenecks.append(
                f"{time_box_summary.delayed_tasks} time-boxed task(s) are delayed."
            )
        if hygiene_summary.areas_requiring_action:
            bottlenecks.append(
                f"{len(hygiene_summary.areas_requiring_action)} factory area(s) require hygiene corrective action."
            )
        for dept, avg in satisfaction_summary.department_averages.items():
            if avg < 3.0:
                bottlenecks.append(
                    f"Worker satisfaction in '{dept}' averages {avg}/5.0 (< 3.0 threshold)."
                )

        return OperationsOverviewResponse(
            company_id=company_id,
            period_start=start_date,
            period_end=end_date,
            turnaround_summary=turnaround_summary,
            time_box_summary=time_box_summary,
            hygiene_summary=hygiene_summary,
            worker_satisfaction_summary=satisfaction_summary,
            bottlenecks=bottlenecks,
            generated_at=datetime.now(timezone.utc),
        )
