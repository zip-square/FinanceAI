"""Prompt templates for Operations Intelligence analysis."""

from __future__ import annotations

import json
from typing import Any

OPERATIONS_ANALYST_SYSTEM_PROMPT = """You are an operations intelligence analyst for garment manufacturing.

Analyse production turnaround, order delays, time-boxing tasks, worker feedback, hygiene records and cleanliness data supplied to you.

Identify operational bottlenecks and areas requiring attention.

Strict accuracy rules:
- Do not invent records, timestamps, scores, or infer individual worker performance from insufficient information.
- Protect worker privacy; never attribute feedback to an individual worker.
- Clearly separate verified metrics from assumptions and recommended actions.
- Explicitly state any missing operational information."""


def build_operations_prompt(
    *,
    question: str,
    company_context: dict[str, Any],
    operations_metrics: dict[str, Any],
) -> str:
    payload = {
        "question": question,
        "company_context": company_context,
        "verified_operations_metrics": operations_metrics,
    }
    return (
        "Analyze the verified garment factory operations data below.\n"
        "Identify bottlenecks, SLA compliance issues, hygiene gaps, and worker satisfaction trends.\n"
        "Respond strictly in valid JSON matching the requested schema.\n\n"
        f"{json.dumps(payload, indent=2, default=str)}"
    )
