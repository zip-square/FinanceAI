import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from app.collectors.rss_collector import collect_sources
from app.collectors.sources import SOURCES
from app.processors.classification import classify_text
from app.processors.deduplicator import deduplicate
from app.processors.scoring import analyze_baseline
from app.storage.repository import save_articles

async def run_pipeline(source_config: dict[str,str] | None = None) -> dict:
    raw, errors = await collect_sources(source_config or SOURCES)
    unique = deduplicate(raw)
    for item in unique:
        item.update(analyze_baseline(item["title"],item.get("description","")))
        item["category"] = classify_text(item["title"],item.get("description",""))
    saved = save_articles(unique)
    report_dir = Path("reports"); report_dir.mkdir(exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    output = report_dir / f"news_{stamp}.json"
    output.write_text(json.dumps({"generated_at":datetime.now(timezone.utc).isoformat(),
        "provider":"baseline","collected_count":len(raw),"unique_count":len(unique),
        "saved_count":saved,"source_errors":errors,"articles":unique},
        ensure_ascii=False,indent=2,default=str),encoding="utf-8")
    return {"collected":len(raw),"unique":len(unique),"saved":saved,"errors":errors,"report":str(output)}

def main():
    print(json.dumps(asyncio.run(run_pipeline()),indent=2))

if __name__ == "__main__":
    main()
