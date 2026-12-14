from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

# These feeds publish directly from the organization or research repository.
# This verifies provenance, not the truth of every claim in an article.
PRIMARY_SOURCE_DOMAINS = {
    "blog.google": "primary_source",
    "huggingface.co": "primary_source",
    "github.blog": "primary_source",
    "blog.cloudflare.com": "primary_source",
    "arxiv.org": "research_preprint",
}

MAX_AGE_HOURS = 72
MIN_IMPORTANCE_SCORE = 35
MAX_BATCH_SIZE = 15
MAX_PER_SOURCE = 5
MAX_RESEARCH_PREPRINTS = 5


def _source_status(url: str) -> str | None:
    host = (urlparse(url).hostname or "").lower()
    for domain, status in PRIMARY_SOURCE_DOMAINS.items():
        if host == domain or host.endswith("." + domain):
            return status
    return None


def curate_articles(items: list[dict], limit: int = MAX_BATCH_SIZE,
                    now: datetime | None = None) -> list[dict]:
    """Return recent, attributable, relevant stories with source diversity.

    'primary_source' means the publisher is the original source. It is not a
    guarantee that every statement is independently fact-checked. arXiv items
    are explicitly marked as preprints, not peer-reviewed findings.
    """
    if not 1 <= limit <= MAX_BATCH_SIZE:
        raise ValueError("limit must be between 1 and 15")

    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=MAX_AGE_HOURS)
    eligible: list[dict] = []

    for original in items:
        item = dict(original)
        status = _source_status(item.get("url", ""))
        published = item.get("published_at")
        if isinstance(published, str):
            try:
                published = datetime.fromisoformat(published.replace("Z", "+00:00"))
            except ValueError:
                continue
        if published is None or status is None:
            continue
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)
        published = published.astimezone(timezone.utc)
        if published < cutoff or published > now + timedelta(hours=6):
            continue
        if int(item.get("importance_score", 0)) < MIN_IMPORTANCE_SCORE:
            continue

        item["verification_status"] = status
        item["verification_note"] = (
            "Published by the original organization/source; this confirms provenance, "
            "not independent verification of every claim."
            if status == "primary_source" else
            "Research preprint hosted on arXiv; do not treat as peer-reviewed evidence."
        )
        item["verification_evidence"] = [{"source": item.get("source", ""),
                                           "url": item.get("url", "")}]
        eligible.append(item)

    eligible.sort(
        key=lambda x: (
            int(x.get("importance_score", 0)),
            x.get("published_at") or datetime.min.replace(tzinfo=timezone.utc),
        ),
        reverse=True,
    )

    selected: list[dict] = []
    source_counts: Counter[str] = Counter()
    preprint_count = 0
    for item in eligible:
        source = item.get("source", "unknown")
        if source_counts[source] >= MAX_PER_SOURCE:
            continue
        if item["verification_status"] == "research_preprint" and preprint_count >= MAX_RESEARCH_PREPRINTS:
            continue
        selected.append(item)
        source_counts[source] += 1
        if item["verification_status"] == "research_preprint":
            preprint_count += 1
        if len(selected) >= limit:
            break

    return selected
