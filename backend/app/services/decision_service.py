"""Management Decision Support System and general Gemini AI analysis service."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from google.genai import types
from pydantic import BaseModel, Field

from app.database.repositories import DataRepository
from app.prompts.decision_prompt import DECISION_SUPPORT_SYSTEM_PROMPT, build_decision_support_prompt
from app.prompts.financial_prompt import FINANCIAL_ANALYST_SYSTEM_PROMPT
from app.prompts.operations_prompt import OPERATIONS_ANALYST_SYSTEM_PROMPT
from app.prompts.research_prompt import RESEARCH_ANALYST_SYSTEM_PROMPT, build_general_ai_prompt
from app.schemas.common import ConfidenceLevel
from app.schemas.decision import (
    AIAnalyzeRequest,
    AIAnalyzeResponse,
    DecisionSupportRequest,
    DecisionSupportResponse,
    RecommendationItem,
)
from app.services.context_service import ContextService
from app.services.gemini_service import GeminiService
from app.utils.calculations import calculate_financial_metrics, calculate_turnaround_summary


class _GeminiDecisionPayload(BaseModel):
    summary: str
    findings: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)
    recommendations: list[RecommendationItem] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium


class _GeminiGeneralPayload(BaseModel):
    summary: str
    key_insights: list[str] = Field(default_factory=list)
    supporting_facts: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium


class DecisionService:
    """Orchestrates context retrieval, verified metric calculation, Gemini reasoning, and report persistence."""

    def __init__(
        self,
        repository: DataRepository,
        context_service: ContextService,
        gemini_service: GeminiService,
    ) -> None:
        self._repo = repository
        self._context = context_service
        self._gemini = gemini_service

    def _build_tool_handlers(self, company_id: str) -> tuple[list[types.FunctionDeclaration], dict[str, Any]]:
        declarations = [
            types.FunctionDeclaration(
                name="get_verified_supplier_delays",
                description="Retrieve verified supplier payment delay metrics for this company.",
                parameters=types.Schema(type=types.Type.OBJECT, properties={}),
            ),
            types.FunctionDeclaration(
                name="get_verified_department_turnaround",
                description="Retrieve verified production turnaround and SLA delay metrics by department.",
                parameters=types.Schema(type=types.Type.OBJECT, properties={}),
            ),
        ]

        def get_verified_supplier_delays() -> dict[str, Any]:
            txs = self._repo.list_financial_transactions(company_id)
            metrics = calculate_financial_metrics(txs)
            return {
                "supplier_trends": [s.model_dump(mode="json") for s in metrics.supplier_trends[:10]],
                "delayed_transactions_count": metrics.delayed_transactions_count,
                "delayed_transactions_total": metrics.delayed_transactions_total,
            }

        def get_verified_department_turnaround() -> dict[str, Any]:
            records = self._repo.list_turnaround_records(company_id)
            summary = calculate_turnaround_summary(company_id, records)
            return {
                "sla_compliance_rate_pct": summary.sla_compliance_rate_pct,
                "delayed_orders_count": summary.delayed_orders_count,
                "department_breakdown": summary.department_breakdown,
            }

        handlers = {
            "get_verified_supplier_delays": get_verified_supplier_delays,
            "get_verified_department_turnaround": get_verified_department_turnaround,
        }
        return declarations, handlers

    @staticmethod
    def _has_verified_domain_data(
        context_bundle: dict[str, Any], calculated_metrics: dict[str, Any]
    ) -> bool:
        fin = calculated_metrics.get("financial") or {}
        if fin.get("transaction_count", 0) > 0:
            return True
        cb = calculated_metrics.get("cross_border") or {}
        if cb.get("total_movements", 0) > 0:
            return True
        ops = calculated_metrics.get("operations") or {}
        if (
            (ops.get("turnaround") or {}).get("total_orders", 0) > 0
            or (ops.get("time_box") or {}).get("total_tasks", 0) > 0
            or (ops.get("hygiene") or {}).get("total_inspections", 0) > 0
            or (ops.get("worker_satisfaction") or {}).get("total_responses", 0) > 0
        ):
            return True
        if context_bundle.get("grant_opportunities") or context_bundle.get("economic_indicators") or context_bundle.get("research_updates"):
            return True
        return False

    def run_decision_support(
        self,
        *,
        company_id: str,
        user_id: str,
        request: DecisionSupportRequest,
    ) -> DecisionSupportResponse:
        domain, context_bundle, calculated_metrics = self._context.build_context(
            company_id=company_id,
            query=request.query,
            domain_hint=request.domain_hint,
            start_date=request.start_date,
            end_date=request.end_date,
        )

        # If there is zero verified domain data, return honest low-confidence transparency without inventing findings
        if not self._has_verified_domain_data(context_bundle, calculated_metrics):
            return DecisionSupportResponse(
                summary="Insufficient verified company data is currently available to answer this management query reliably.",
                findings=[],
                evidence=[],
                recommendations=[],
                risks=["Acting without verified transaction or operational records risks incorrect decisions."],
                missing_information=[
                    "Upload financial transactions, cross-border movements, or operational records for this organisation."
                ],
                confidence=ConfidenceLevel.low,
                domain_analyzed=domain,
                report_id=None,
                generated_at=datetime.now(timezone.utc),
            )

        prompt = build_decision_support_prompt(
            query=request.query,
            domain=domain,
            context_bundle=context_bundle,
            calculated_metrics=calculated_metrics,
        )
        declarations, handlers = self._build_tool_handlers(company_id)

        ai_payload, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=DECISION_SUPPORT_SYSTEM_PROMPT,
            user_prompt=prompt,
            response_schema=_GeminiDecisionPayload,
            tool_declarations=declarations,
            tool_handlers=handlers,
        )

        report_id: str | None = None
        if request.save_report:
            report = self._repo.save_ai_report(
                company_id,
                {
                    "requested_by": user_id,
                    "module": f"decision_support:{domain}",
                    "query_text": request.query,
                    "model_used": model_used,
                    "summary": ai_payload.summary,
                    "structured_output": ai_payload.model_dump(mode="json"),
                    "confidence": ai_payload.confidence.value,
                    "token_usage": token_usage,
                },
            )
            report_id = str(report["id"])
            if ai_payload.recommendations:
                self._repo.save_decision_recommendations(
                    company_id,
                    report_id,
                    [rec.model_dump(mode="json") for rec in ai_payload.recommendations],
                )

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="decision_support_query",
            resource_type="ai_analysis_reports",
            resource_id=report_id,
            details={"domain": domain, "model_used": model_used, "token_usage": token_usage},
        )

        return DecisionSupportResponse(
            summary=ai_payload.summary,
            findings=ai_payload.findings,
            evidence=ai_payload.evidence,
            recommendations=ai_payload.recommendations,
            risks=ai_payload.risks,
            missing_information=ai_payload.missing_information,
            confidence=ai_payload.confidence,
            domain_analyzed=domain,
            report_id=report_id,
            generated_at=datetime.now(timezone.utc),
        )

    def run_general_analysis(
        self,
        *,
        company_id: str,
        user_id: str,
        request: AIAnalyzeRequest,
    ) -> AIAnalyzeResponse:
        domain, context_bundle, calculated_metrics = self._context.build_context(
            company_id=company_id,
            query=request.prompt,
            domain_hint=request.module if request.module != "general" else "auto",
            start_date=request.start_date,
            end_date=request.end_date,
        )
        system_prompt_map = {
            "financial": FINANCIAL_ANALYST_SYSTEM_PROMPT,
            "operations": OPERATIONS_ANALYST_SYSTEM_PROMPT,
            "cross_border": FINANCIAL_ANALYST_SYSTEM_PROMPT,
            "research": RESEARCH_ANALYST_SYSTEM_PROMPT,
            "general": DECISION_SUPPORT_SYSTEM_PROMPT,
        }
        system_prompt = system_prompt_map.get(request.module, DECISION_SUPPORT_SYSTEM_PROMPT)

        user_prompt = build_general_ai_prompt(
            module=request.module,
            prompt=request.prompt,
            context_bundle={"context": context_bundle, "calculated_metrics": calculated_metrics},
        )

        ai_payload, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_schema=_GeminiGeneralPayload,
        )

        report_id: str | None = None
        if request.save_report:
            report = self._repo.save_ai_report(
                company_id,
                {
                    "requested_by": user_id,
                    "module": request.module,
                    "query_text": request.prompt,
                    "model_used": model_used,
                    "summary": ai_payload.summary,
                    "structured_output": ai_payload.model_dump(mode="json"),
                    "confidence": ai_payload.confidence.value,
                    "token_usage": token_usage,
                },
            )
            report_id = str(report["id"])

        return AIAnalyzeResponse(
            module=request.module,
            summary=ai_payload.summary,
            key_insights=ai_payload.key_insights,
            supporting_facts=ai_payload.supporting_facts,
            assumptions=ai_payload.assumptions,
            recommended_actions=ai_payload.recommended_actions,
            missing_information=ai_payload.missing_information,
            confidence=ai_payload.confidence,
            model_used=model_used,
            token_usage=token_usage,
            report_id=report_id,
            context_summary={"domain_inferred": domain, "metrics_domains": list(calculated_metrics.keys())},
        )
