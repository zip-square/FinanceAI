import asyncio
import json
import uuid
from datetime import datetime, timezone

from app.collectors.rss_collector import collect_sources
from app.collectors.article_extractor import enrich_articles
from app.collectors.sources import SOURCES
from app.config.settings import LATEST_REPORT_PATH, GEMINI_MODEL
from app.processors.classification import classify_text
from app.processors.deduplicator import deduplicate
from app.processors.scoring import analyze_baseline
from app.processors.curation import curate_articles, MAX_BATCH_SIZE, MAX_AGE_HOURS
from app.storage.repository import save_articles
from app.intelligence.gemini import enrich_with_gemini


async def run_pipeline(source_config: dict[str, str] | None = None,
                       extract_content: bool = True,
                       use_gemini: bool = True) -> dict:
    raw, source_errors = await collect_sources(source_config or SOURCES)
    candidates = deduplicate(raw)

    # Rank RSS metadata first so only a bounded shortlist is downloaded.
    for item in candidates:
        description = item.get("description", "")
        item.update(analyze_baseline(item["title"], description))
        item["category"] = classify_text(item["title"], description)

    shortlist = curate_articles(candidates, limit=MAX_BATCH_SIZE)
    extraction_errors = []
    if extract_content and shortlist:
        shortlist, extraction_errors = await enrich_articles(shortlist)

    # Re-score with extracted text, then enforce provenance, age and relevance gates.
    for item in shortlist:
        analysis_text = item.get("content") or item.get("description", "")
        item.update(analyze_baseline(item["title"], analysis_text))
        item["category"] = classify_text(item["title"], analysis_text)

    curated = curate_articles(shortlist, limit=MAX_BATCH_SIZE)
    batch_id = f"news-{datetime.now(timezone.utc):%Y%m%d-%H%M%S}-{uuid.uuid4().hex[:6]}"
    for index, item in enumerate(curated, start=1):
        item["id"] = f"{batch_id}-{index:02d}"

    gemini_error = None
    if use_gemini:
        curated, gemini_error = await enrich_with_gemini(curated)
    else:
        for item in curated:
            item["analysis_provider"] = "baseline"
            item["ai_analysis_status"] = "skipped"

    saved = save_articles(curated)
    provider = "gemini" if curated and all(x.get("analysis_provider") == "gemini" for x in curated) else (
        "baseline_fallback" if use_gemini else "baseline"
    )
    report = {
        "batch_id": batch_id,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "provider": provider,
        "gemini_model": GEMINI_MODEL if provider == "gemini" else None,
        "selection_policy": {
            "max_articles": MAX_BATCH_SIZE,
            "max_age_hours": MAX_AGE_HOURS,
            "minimum_importance_score": 35,
            "maximum_per_source": 5,
            "maximum_research_preprints": 5,
            "allowed_provenance": ["primary_source", "research_preprint"],
            "note": "Provenance filtering is not independent fact-checking. arXiv entries are preprints.",
        },
        "collected_count": len(raw),
        "candidate_count": len(candidates),
        "shortlisted_count": len(shortlist),
        "selected_count": len(curated),
        "saved_count": saved,
        "content_extracted_count": sum(bool(x.get("content")) for x in curated),
        "source_errors": source_errors,
        "extraction_errors": extraction_errors,
        "gemini_error": gemini_error,
        "articles": curated,
    }

    LATEST_REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    LATEST_REPORT_PATH.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, default=str),
        encoding="utf-8",
    )
    return {
        "batch_id": batch_id,
        "collected": len(raw),
        "candidates": len(candidates),
        "shortlisted": len(shortlist),
        "selected": len(curated),
        "saved": saved,
        "content_extracted": sum(bool(x.get("content")) for x in curated),
        "analysis_provider": provider,
        "gemini_error": gemini_error,
        "source_errors": source_errors,
        "extraction_errors": len(extraction_errors),
        "report": str(LATEST_REPORT_PATH),
    }


def main():
    print(json.dumps(asyncio.run(run_pipeline()), indent=2))


if __name__ == "__main__":
    main()
