from __future__ import annotations

import asyncio

import httpx
import trafilatura

from app.config.settings import REQUEST_TIMEOUT_SECONDS, USER_AGENT

MAX_CONTENT_CHARS = 30000
MAX_CONCURRENT_EXTRACTIONS = 8


async def extract_article_text(client: httpx.AsyncClient, url: str) -> str:
    """Fetch and extract readable article text. Returns empty text on extraction failure."""
    response = await client.get(url, headers={"User-Agent": USER_AGENT})
    response.raise_for_status()
    content_type = response.headers.get("content-type", "").lower()
    if "html" not in content_type and "text/" not in content_type:
        return ""
    text = trafilatura.extract(
        response.text,
        include_comments=False,
        include_tables=False,
        favor_precision=True,
    )
    return (text or "")[:MAX_CONTENT_CHARS]


async def enrich_articles(items: list[dict]) -> tuple[list[dict], list[dict]]:
    """Extract article bodies concurrently while isolating individual failures."""
    errors = []
    timeout = httpx.Timeout(REQUEST_TIMEOUT_SECONDS)
    limits = httpx.Limits(
        max_connections=MAX_CONCURRENT_EXTRACTIONS,
        max_keepalive_connections=MAX_CONCURRENT_EXTRACTIONS,
    )
    semaphore = asyncio.Semaphore(MAX_CONCURRENT_EXTRACTIONS)

    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, limits=limits) as client:
        async def enrich_one(item: dict) -> None:
            async with semaphore:
                try:
                    item["content"] = await extract_article_text(client, item["url"])
                    item["content_extracted"] = bool(item["content"])
                except (httpx.HTTPError, ValueError) as exc:
                    item["content"] = ""
                    item["content_extracted"] = False
                    errors.append({"url": item["url"], "error": str(exc)[:300]})

        await asyncio.gather(*(enrich_one(item) for item in items))

    return items, errors
