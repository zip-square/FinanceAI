"""Prompt templates for Economic, Technology Research, and General AI intelligence."""

from __future__ import annotations

import json
from typing import Any

RESEARCH_ANALYST_SYSTEM_PROMPT = """You are a garment and textile industry intelligence analyst covering economic indicators, textile manufacturing technology, sustainability, new product development, and grant eligibility.

Strict accuracy rules:
- Analyse only the verified records, source metadata, and company context supplied to you.
- Never invent economic figures, live news articles, research publications, URLs, or grant deadlines.
- If verified records are absent or labelled as sample data, explicitly note that in missing_information or assumptions.
- Clearly separate verified facts, assumptions, and recommendations."""


def build_general_ai_prompt(
    *,
    module: str,
    prompt: str,
    context_bundle: dict[str, Any],
) -> str:
    payload = {
        "module": module,
        "user_prompt": prompt,
        "verified_context": context_bundle,
    }
    return (
        "Provide structured intelligence strictly grounded in the verified context below.\n"
        "Respond strictly in valid JSON matching the requested schema.\n\n"
        f"{json.dumps(payload, indent=2, default=str)}"
    )
