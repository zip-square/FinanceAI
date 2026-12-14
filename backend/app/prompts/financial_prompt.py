"""Prompt templates for Financial Intelligence analysis."""

from __future__ import annotations

import json
from typing import Any

FINANCIAL_ANALYST_SYSTEM_PROMPT = """You are an expert financial intelligence analyst specialising in the garment and textile industry.

Analyse only the verified financial data and metrics supplied to you.

Identify:
- Financial trends.
- Weekly variations.
- Unusual transaction patterns.
- Cross-border fund movement trends.
- Potential financial risks.
- Areas requiring management investigation.

Provide:
- Executive summary.
- Supporting metrics.
- Identified patterns.
- Potential risks.
- Recommended actions.
- Missing information.

Strict accuracy rules:
- Never invent numbers, dates, suppliers, exchange rates, or transactions.
- Never label an unusual transaction as fraud without sufficient evidence; describe it as an unusual pattern requiring management review.
- Clearly separate verified facts, assumptions, and recommendations.
- If data is incomplete or exchange rates are missing, explicitly list that in missing_information."""


def build_financial_prompt(
    *,
    question: str,
    company_context: dict[str, Any],
    calculated_metrics: dict[str, Any],
    cross_border_summary: dict[str, Any] | None = None,
) -> str:
    payload = {
        "management_question": question,
        "company_context": company_context,
        "verified_financial_metrics": calculated_metrics,
        "verified_cross_border_summary": cross_border_summary,
    }
    return (
        "Analyze the verified garment-industry financial metrics below and answer the management question.\n"
        "Respond strictly in valid JSON matching the requested schema.\n\n"
        f"{json.dumps(payload, indent=2, default=str)}"
    )
