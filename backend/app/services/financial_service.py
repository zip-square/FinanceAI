"""Financial Intelligence service orchestrating uploads, metrics, cross-border analytics, and AI interpretation."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any

from app.database.repositories import DataRepository
from app.prompts.financial_prompt import FINANCIAL_ANALYST_SYSTEM_PROMPT, build_financial_prompt
from app.schemas.financial import (
    CrossBorderAnalysisResponse,
    FinancialAIInterpretation,
    FinancialAnalyzeRequest,
    FinancialAnalyzeResponse,
    FinancialMetricsBundle,
    FinancialUploadResponse,
    WeeklyFinancialResponse,
)
from app.services.context_service import ContextService
from app.services.data_processing import DataProcessingService, DatasetKind
from app.services.gemini_service import GeminiService
from app.utils.calculations import calculate_cross_border_analysis, calculate_financial_metrics


class FinancialService:
    """Provides verified financial calculations and Gemini-interpreted intelligence."""

    def __init__(
        self,
        repository: DataRepository,
        data_processor: DataProcessingService,
        context_service: ContextService,
        gemini_service: GeminiService,
    ) -> None:
        self._repo = repository
        self._processor = data_processor
        self._context = context_service
        self._gemini = gemini_service

    def process_upload(
        self,
        *,
        company_id: str,
        user_id: str,
        filename: str,
        file_format: str,
        content: bytes,
        file_sha256: str,
        dataset_type: DatasetKind = "financial_transactions",
        is_sample_data: bool = False,
    ) -> FinancialUploadResponse:
        dataset_record, saved_rows, quality = self._processor.process_dataset(
            company_id=company_id,
            user_id=user_id,
            filename=filename,
            file_format=file_format,
            content=content,
            file_sha256=file_sha256,
            dataset_type=dataset_type,
            is_sample_data=is_sample_data,
        )

        fin_metrics: FinancialMetricsBundle | None = None
        cb_summary: CrossBorderAnalysisResponse | None = None

        if dataset_type == "financial_transactions":
            all_txs = self._repo.list_financial_transactions(company_id)
            fin_metrics = calculate_financial_metrics(all_txs)
            if fin_metrics.weekly_summaries:
                self._repo.save_weekly_financial_summaries(
                    company_id,
                    [w.model_dump(mode="json") for w in fin_metrics.weekly_summaries],
                )
        elif dataset_type == "cross_border_movements":
            movements = self._repo.list_cross_border_movements(company_id)
            indicators = self._repo.list_economic_indicators(company_id=company_id)
            cb_summary = calculate_cross_border_analysis(
                company_id=company_id,
                movements=movements,
                verified_indicators=indicators,
            )

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="financial_dataset_upload",
            resource_type="uploaded_datasets",
            resource_id=str(dataset_record["id"]),
            details={
                "dataset_type": dataset_type,
                "filename": filename,
                "saved_rows": len(saved_rows),
                "invalid_rows": quality.invalid_rows_count,
            },
        )

        return FinancialUploadResponse(
            dataset_id=str(dataset_record["id"]),
            dataset_type="cross_border_movements" if dataset_type == "cross_border_movements" else "financial_transactions",
            filename=filename,
            quality_report=quality,
            financial_metrics=fin_metrics,
            cross_border_summary=cb_summary,
            uploaded_at=datetime.now(timezone.utc),
        )

    def get_weekly_summary(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> WeeklyFinancialResponse:
        txs = self._repo.list_financial_transactions(
            company_id, start_date=start_date, end_date=end_date
        )
        metrics = calculate_financial_metrics(txs)
        total_weeks = len(metrics.weekly_summaries)
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size
        paged_weeks = metrics.weekly_summaries[start_idx:end_idx]

        return WeeklyFinancialResponse(
            company_id=company_id,
            weeks=paged_weeks,
            overall_metrics=metrics,
            pagination={
                "page": page,
                "page_size": page_size,
                "total_items": total_weeks,
                "total_pages": (total_weeks + page_size - 1) // page_size if total_weeks else 0,
            },
        )

    def get_cross_border_analysis(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> CrossBorderAnalysisResponse:
        movements = self._repo.list_cross_border_movements(
            company_id, start_date=start_date, end_date=end_date
        )
        indicators = self._repo.list_economic_indicators(company_id=company_id)
        return calculate_cross_border_analysis(
            company_id=company_id,
            movements=movements,
            verified_indicators=indicators,
        )

    def analyze_with_ai(
        self,
        *,
        company_id: str,
        user_id: str,
        request: FinancialAnalyzeRequest,
    ) -> FinancialAnalyzeResponse:
        txs = self._repo.list_financial_transactions(
            company_id, start_date=request.start_date, end_date=request.end_date
        )
        fin_metrics = calculate_financial_metrics(txs)

        cb_summary: CrossBorderAnalysisResponse | None = None
        if request.include_cross_border:
            cb_summary = self.get_cross_border_analysis(
                company_id, start_date=request.start_date, end_date=request.end_date
            )

        _, context_bundle, _ = self._context.build_context(
            company_id=company_id,
            query=request.question,
            domain_hint="financial",
            start_date=request.start_date,
            end_date=request.end_date,
        )

        prompt = build_financial_prompt(
            question=request.question,
            company_context=context_bundle,
            calculated_metrics=fin_metrics.model_dump(mode="json"),
            cross_border_summary=cb_summary.model_dump(mode="json") if cb_summary else None,
        )

        interpretation, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=FINANCIAL_ANALYST_SYSTEM_PROMPT,
            user_prompt=prompt,
            response_schema=FinancialAIInterpretation,
        )

        report_id: str | None = None
        if request.save_report:
            report = self._repo.save_ai_report(
                company_id,
                {
                    "requested_by": user_id,
                    "module": "financial",
                    "query_text": request.question,
                    "model_used": model_used,
                    "summary": interpretation.executive_summary,
                    "structured_output": interpretation.model_dump(mode="json"),
                    "confidence": interpretation.confidence.value,
                    "token_usage": token_usage,
                },
            )
            report_id = str(report["id"])

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="financial_ai_analyze",
            resource_type="ai_analysis_reports",
            resource_id=report_id,
            details={"model_used": model_used, "token_usage": token_usage},
        )

        return FinancialAnalyzeResponse(
            company_id=company_id,
            calculated_metrics=fin_metrics,
            cross_border_summary=cb_summary,
            ai_interpretation=interpretation,
            report_id=report_id,
            analyzed_at=datetime.now(timezone.utc),
        )
