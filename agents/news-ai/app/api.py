from __future__ import annotations

import hmac
import json
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Header, HTTPException, Query, status

from app.config.settings import API_KEY, APP_NAME, LATEST_REPORT_PATH
from app.pipeline import run_pipeline

app = FastAPI(
    title=APP_NAME,
    description="Curated technology news API. Source provenance is disclosed; this is not a fact-checking service.",
    version="1.0.0",
)


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if not API_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="News API is not configured. Set NEWS_API_KEY on the service.",
        )
    if not x_api_key or not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED,
                            detail="Invalid or missing API key.")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": APP_NAME, "timestamp": datetime.now(timezone.utc)}


@app.get("/api/v1/news/top", dependencies=[Depends(require_api_key)])
def get_top_news(limit: int = Query(default=15, ge=1, le=15)) -> dict:
    if not LATEST_REPORT_PATH.exists():
        raise HTTPException(status_code=404, detail="No curated news batch exists yet. Run a refresh first.")
    try:
        report = json.loads(LATEST_REPORT_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        raise HTTPException(status_code=500, detail="Latest news report could not be read.")
    articles = report.get("articles", [])[:limit]
    return {
        "batch_id": report.get("batch_id"),
        "generated_at": report.get("generated_at"),
        "total_articles": len(articles),
        "selection_policy": report.get("selection_policy"),
        "articles": articles,
    }


@app.get("/api/v1/news/categories", dependencies=[Depends(require_api_key)])
def get_categories() -> dict:
    if not LATEST_REPORT_PATH.exists():
        return {"categories": []}
    report = json.loads(LATEST_REPORT_PATH.read_text(encoding="utf-8"))
    return {"categories": sorted({a.get("category", "Unclassified") for a in report.get("articles", [])})}


@app.get("/api/v1/news/{article_id}", dependencies=[Depends(require_api_key)])
def get_news_article(article_id: str) -> dict:
    if not LATEST_REPORT_PATH.exists():
        raise HTTPException(status_code=404, detail="No curated news batch exists yet.")
    report = json.loads(LATEST_REPORT_PATH.read_text(encoding="utf-8"))
    for article in report.get("articles", []):
        if str(article.get("id")) == article_id:
            return article
    raise HTTPException(status_code=404, detail="Article not found in the latest batch.")


@app.post("/api/v1/news/refresh", dependencies=[Depends(require_api_key)])
async def refresh_news() -> dict:
    return await run_pipeline()
