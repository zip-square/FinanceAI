from datetime import datetime, timedelta, timezone

from app.processors.curation import curate_articles


def article(url, published_at, score=80, title="AI platform announcement", source="Google AI Blog"):
    return {
        "title": title,
        "source": source,
        "url": url,
        "published_at": published_at,
        "importance_score": score,
    }


def test_only_known_primary_sources_and_recent_articles_are_selected():
    now = datetime.now(timezone.utc)
    rows = [
        article("https://blog.google/technology/ai/story", now - timedelta(hours=2)),
        article("https://unknown.example/news", now - timedelta(hours=1)),
        article("https://blog.google/technology/ai/old", now - timedelta(days=5)),
        article("https://blog.google/technology/ai/low", now - timedelta(hours=1), score=10),
    ]
    selected = curate_articles(rows, now=now)
    assert len(selected) == 1
    assert selected[0]["verification_status"] == "primary_source"
    assert "not independent verification" in selected[0]["verification_note"]


def test_arxiv_is_explicitly_marked_as_preprint():
    now = datetime.now(timezone.utc)
    selected = curate_articles([
        article("https://arxiv.org/abs/1234.5678", now - timedelta(hours=1), source="arXiv cs.AI")
    ], now=now)
    assert selected[0]["verification_status"] == "research_preprint"
    assert "do not treat as peer-reviewed" in selected[0]["verification_note"]


def test_curation_never_returns_more_than_15():
    now = datetime.now(timezone.utc)
    rows = [
        article(f"https://blog.google/story/{i}", now - timedelta(minutes=i),
                title=f"Story {i}", source=f"Google AI Blog {i % 4}")
        for i in range(20)
    ]
    assert len(curate_articles(rows, now=now)) == 15


def test_arxiv_cannot_dominate_the_batch():
    now = datetime.now(timezone.utc)
    rows = [
        article(f"https://arxiv.org/abs/{i}", now - timedelta(minutes=i),
                title=f"Research {i}", source="arXiv cs.LG")
        for i in range(12)
    ]
    rows += [
        article(f"https://blog.google/story/{i}", now - timedelta(minutes=i),
                title=f"Official update {i}")
        for i in range(12)
    ]
    selected = curate_articles(rows, now=now)
    assert sum(x["verification_status"] == "research_preprint" for x in selected) == 5
    assert len(selected) == 10
