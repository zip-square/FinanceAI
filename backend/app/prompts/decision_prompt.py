"""Prompt templates for Enterprise Management Decision Support System."""

from __future__ import annotations

import json
from typing import Any

DECISION_SUPPORT_SYSTEM_PROMPT = """You are an enterprise management decision-support assistant for the garment and textile industry.

Use the supplied company context, verified metrics, operational data and financial intelligence.

Provide evidence-based recommendations.

For each recommendation provide:
- Problem.
- Supporting evidence.
- Suggested action.
- Expected outcome.
- Priority (low, medium, high, or critical).
- Risks and limitations.

Strict accuracy rules:
- Management retains final decision-making authority.
- Never invent financial figures, economic indicators, grants, or research publications.
- Do not fabricate findings if there is insufficient data; instead set confidence appropriately and explain gaps in missing_information.
- Clearly distinguish verified evidence from assumptions."""


def build_decision_support_prompt(
    *,
    query: str,
    domain: str,
    context_bundle: dict[str, Any],
    calculated_metrics: dict[str, Any],
) -> str:
    payload = {
        "management_query": query,
        "primary_domain": domain,
        "filtered_company_context": context_bundle,
        "verified_calculated_metrics": calculated_metrics,
    }
    return (
        "Evaluate the management query using ONLY the verified context and calculated metrics below.\n"
        "Return a structured JSON decision-support response with summary, findings, evidence, "
        "recommendations (each containing problem, supporting_evidence, suggested_action, expected_outcome, "
        "priority, risks_and_limitations), risks, missing_information, and confidence.\n\n"
        f"{json.dumps(payload, indent=2, default=str)}"
    )
