from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from time import mktime
from typing import Any
import feedparser
import httpx
from app.config.settings import MAX_ARTICLES_PER_SOURCE, REQUEST_TIMEOUT_SECONDS, USER_AGENT

def _parse_date(entry: Any):
    value = entry.get("published") or entry.get("updated")
    if value:
        try:
            dt = parsedate_to_datetime(value)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except (TypeError, ValueError, OverflowError):
            pass
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    if parsed:
        try:
            return datetime.fromtimestamp(mktime(parsed), tz=timezone.utc)
        except (TypeError, ValueError, OverflowError):
            return None
    return None

async def collect_feed(client: httpx.AsyncClient, name: str, url: str) -> list[dict]:
    response = await client.get(url, headers={"User-Agent": USER_AGENT})
    response.raise_for_status()
    parsed = feedparser.parse(response.text)
    now = datetime.now(timezone.utc)
    items = []
    for entry in parsed.entries[:MAX_ARTICLES_PER_SOURCE]:
        link, title = entry.get("link"), (entry.get("title") or "").strip()
        if not link or not title:
            continue
        items.append({
            "title": title[:500], "source": name, "url": link,
            "published_at": _parse_date(entry), "collected_at": now,
            "description": (entry.get("summary") or entry.get("description") or "")[:12000],
            "content": "",
        })
    return items

async def collect_sources(sources: dict[str, str]) -> tuple[list[dict], list[dict]]:
    collected, errors = [], []
    async with httpx.AsyncClient(timeout=httpx.Timeout(REQUEST_TIMEOUT_SECONDS), follow_redirects=True) as client:
        for name, url in sources.items():
            try:
                collected.extend(await collect_feed(client, name, url))
            except (httpx.HTTPError, ValueError) as exc:
                errors.append({"source": name, "error": str(exc)[:500]})
    return collected, errors
