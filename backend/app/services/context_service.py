"""Context Engineering layer: domain-filtered, org-isolated, size-bounded context retrieval."""

from __future__ import annotations

import json
from datetime import date
from typing import Any

from app.config import Settings, get_settings
from app.database.repositories import DataRepository
from app.utils.calculations import (
    calculate_cross_border_analysis,
    calculate_financial_metrics,
    calculate_hygiene_summary,
    calculate_time_box_summary,
    calculate_turnaround_summary,
    calculate_worker_satisfaction_summary,
)


class ContextService:
    """Retrieves and filters relevant business context without dumping all company records."""

    DOMAIN_KEYWORDS: dict[str, tuple[str, ...]] = {
        "financial": ("payment", "supplier", "cash", "flow", "invoice", "transaction", "expense", "revenue", "delay"),
        "cross_border": ("cross-border", "country", "international", "export", "import", "currency", "exchange", "fx"),
        "operations": ("turnaround", "24", "factory", "hygiene", "clean", "worker", "satisfaction", "time", "order", "bottleneck"),
        "grants": ("grant", "funding", "subsidy", "eligibility", "scheme", "loan"),
        "research": ("technology", "research", "automation", "sustainability", "material", "inflation", "economic"),
    }

    def __init__(self, repository: DataRepository, settings: Settings | None = None) -> None:
        self._repo = repository
        self._settings = settings or get_settings()

    def infer_domain(self, query: str, domain_hint: str = "auto") -> str:
        """Determine the most relevant business domain(s) from query text or explicit hint."""
        if domain_hint and domain_hint != "auto":
            return domain_hint
        q_lower = query.lower()
        scores: dict[str, int] = {}
        for domain, kws in self.DOMAIN_KEYWORDS.items():
            scores[domain] = sum(1 for kw in kws if kw in q_lower)
        best_domain = max(scores, key=lambda k: scores[k])
        return best_domain if scores[best_domain] > 0 else "general"

    def build_context(
        self,
        *,
        company_id: str,
        query: str,
        domain_hint: str = "auto",
        start_date: date | None = None,
        end_date: date | None = None,
        max_reports: int = 3,
    ) -> tuple[str, dict[str, Any], dict[str, Any]]:
        """Build (domain, context_bundle, calculated_metrics) filtered by org, domain, dates, and char budget."""
        domain = self.infer_domain(query, domain_hint)
        company = self._repo.get_company(company_id) or {
            "id": company_id,
            "name": "Garment Connect Organisation",
            "industry_sector": "garment_textile",
            "country": "Unknown",
            "base_currency": "USD",
            "objectives": [],
        }

        context_bundle: dict[str, Any] = {
            "company_profile": {
                "company_id": company_id,
                "name": company.get("name"),
                "industry_sector": company.get("industry_sector"),
                "country": company.get("country"),
                "base_currency": company.get("base_currency"),
                "objectives": company.get("objectives", []),
            },
            "date_filter": {
                "start_date": start_date.isoformat() if start_date else None,
                "end_date": end_date.isoformat() if end_date else None,
            },
        }
        calculated_metrics: dict[str, Any] = {}

        include_fin = domain in {"financial", "cross_border", "general"}
        include_cb = domain in {"cross_border", "financial", "general"}
        include_ops = domain in {"operations", "general"}
        include_econ = domain in {"financial", "cross_border", "research", "general"}
        include_grants = domain in {"grants", "general"}
        include_research = domain in {"research"}

        if include_fin:
            txs = self._repo.list_financial_transactions(
                company_id, start_date=start_date, end_date=end_date
            )
            fin_bundle = calculate_financial_metrics(txs)
            calculated_metrics["financial"] = fin_bundle.model_dump(mode="json")
            # Supply bounded recent sample of delayed/relevant transactions only
            delayed_sample = [
                {
                    "id": t.get("external_transaction_id"),
                    "date": t.get("transaction_date"),
                    "supplier": t.get("supplier"),
                    "amount": t.get("amount"),
                    "currency": t.get("currency"),
                    "status": t.get("payment_status"),
                }
                for t in txs
                if str(t.get("payment_status", "")).lower() in {"delayed", "overdue", "late"}
            ][:15]
            context_bundle["delayed_transaction_samples"] = delayed_sample

        if include_cb:
            cb_rows = self._repo.list_cross_border_movements(
                company_id, start_date=start_date, end_date=end_date
            )
            indicators = self._repo.list_economic_indicators(company_id=company_id)
            cb_summary = calculate_cross_border_analysis(
                company_id=company_id,
                movements=cb_rows,
                verified_indicators=indicators,
            )
            calculated_metrics["cross_border"] = cb_summary.model_dump(mode="json")

        if include_ops:
            turnaround = self._repo.list_turnaround_records(
                company_id, start_date=start_date, end_date=end_date
            )
            tasks = self._repo.list_time_box_tasks(company_id)
            hygiene = self._repo.list_hygiene_inspections(
                company_id, start_date=start_date, end_date=end_date
            )
            feedback = self._repo.list_worker_feedback(
                company_id, start_date=start_date, end_date=end_date
            )
            calculated_metrics["operations"] = {
                "turnaround": calculate_turnaround_summary(company_id, turnaround).model_dump(
                    mode="json", exclude={"records"}
                ),
                "time_box": calculate_time_box_summary(tasks).model_dump(mode="json"),
                "hygiene": calculate_hygiene_summary(hygiene).model_dump(mode="json"),
                "worker_satisfaction": calculate_worker_satisfaction_summary(feedback).model_dump(
                    mode="json"
                ),
            }

        if include_econ:
            indicators = self._repo.list_economic_indicators(company_id=company_id)[:10]
            context_bundle["economic_indicators"] = [
                {
                    "name": i.get("indicator_name"),
                    "country": i.get("country"),
                    "period_date": i.get("period_date"),
                    "value": i.get("value"),
                    "unit": i.get("unit"),
                    "source_name": i.get("source_name"),
                    "is_sample_data": i.get("is_sample_data", False),
                }
                for i in indicators
            ]

        if include_grants:
            grants = self._repo.list_grant_opportunities(company_id=company_id)[:10]
            context_bundle["grant_opportunities"] = [
                {
                    "grant_name": g.get("grant_name"),
                    "sector": g.get("sector"),
                    "geographic_restrictions": g.get("geographic_restrictions"),
                    "eligibility": g.get("eligibility"),
                    "deadline": g.get("application_deadline"),
                    "official_source_url": g.get("official_source_url"),
                }
                for g in grants
            ]

        if include_research:
            updates = self._repo.list_research_updates(company_id=company_id)[:10]
            context_bundle["research_updates"] = [
                {
                    "title": u.get("title"),
                    "category": u.get("category"),
                    "published_at": u.get("published_at"),
                    "source_name": u.get("source_name"),
                    "source_url": u.get("source_url"),
                    "is_sample_data": u.get("is_sample_data", False),
                }
                for u in updates
            ]

        # Retrieve relevant historical reports (bounded)
        past_reports = self._repo.list_ai_reports(company_id, limit=max_reports)
        if past_reports:
            context_bundle["recent_historical_reports"] = [
                {
                    "module": r.get("module"),
                    "summary": str(r.get("summary", ""))[:300],
                    "confidence": r.get("confidence"),
                    "created_at": r.get("created_at"),
                }
                for r in past_reports
            ]

        # Enforce context size budget
        context_bundle, calculated_metrics = self._enforce_size_budget(
            context_bundle, calculated_metrics, self._settings.GEMINI_MAX_CONTEXT_CHARS
        )
        return domain, context_bundle, calculated_metrics

    @staticmethod
    def _enforce_size_budget(
        context_bundle: dict[str, Any],
        calculated_metrics: dict[str, Any],
        max_chars: int,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        serialized = json.dumps({"ctx": context_bundle, "m": calculated_metrics}, default=str)
        if len(serialized) <= max_chars:
            return context_bundle, calculated_metrics

        # Trim verbose sample lists first while preserving calculated aggregates
        for key in ("delayed_transaction_samples", "recent_historical_reports", "research_updates"):
            if key in context_bundle and isinstance(context_bundle[key], list):
                context_bundle[key] = context_bundle[key][:3]
        return context_bundle, calculated_metrics
