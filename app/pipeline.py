import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from app.collectors.rss_collector import collect_sources
from app.collectors.article_extractor import enrich_articles
from app.collectors.sources import SOURCES
from app.processors.classification import classify_text
from app.processors.deduplicator import deduplicate
from app.processors.scoring import analyze_baseline
from app.storage.repository import save_articles

async def run_pipeline(source_config: dict[str,str] | None = None, extract_content: bool = True) -> dict:
    raw, errors = await collect_sources(source_config or SOURCES)
    unique = deduplicate(raw)
    extraction_errors = []
    if extract_content and unique:
        unique, extraction_errors = await enrich_articles(unique)
    for item in unique:
        analysis_text = item.get("content") or item.get("description", "")
        item.update(analyze_baseline(item["title"], analysis_text))
        item["category"] = classify_text(item["title"], analysis_text)
    saved = save_articles(unique)
    report_dir = Path("reports"); report_dir.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    output = report_dir / f"news_{stamp}.json"
    output.write_text(json.dumps({"generated_at":datetime.now(timezone.utc).isoformat(),
        "provider":"baseline","collected_count":len(raw),"unique_count":len(unique),
        "saved_count":saved,"source_errors":errors,"extraction_errors":extraction_errors,
        "articles":unique},ensure_ascii=False,indent=2,default=str),encoding="utf-8")
    return {"collected":len(raw),"unique":len(unique),"saved":saved,
        "content_extracted":sum(bool(x.get("content")) for x in unique),
        "source_errors":errors,"extraction_errors":len(extraction_errors),"report":str(output)}

def main():
    print(json.dumps(asyncio.run(run_pipeline()),indent=2))

if __name__ == "__main__":
    main()
