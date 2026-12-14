import json

from fastapi.testclient import TestClient

import app.api as news_api


def test_health_is_public():
    client = TestClient(news_api.app)
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_news_endpoint_requires_api_key(monkeypatch):
    monkeypatch.setattr(news_api, "API_KEY", "test-secret")
    client = TestClient(news_api.app)
    assert client.get("/api/v1/news/top").status_code == 401


def test_news_endpoint_returns_only_requested_top_items(tmp_path, monkeypatch):
    monkeypatch.setattr(news_api, "API_KEY", "test-secret")
    report_path = tmp_path / "latest.json"
    report_path.write_text(json.dumps({
        "batch_id": "test-batch",
        "generated_at": "2026-12-14T00:00:00+00:00",
        "selection_policy": {"max_articles": 15},
        "articles": [{"id": str(i), "title": f"Story {i}", "category": "AI"} for i in range(12)],
    }), encoding="utf-8")
    monkeypatch.setattr(news_api, "LATEST_REPORT_PATH", report_path)
    client = TestClient(news_api.app)
    response = client.get("/api/v1/news/top?limit=10", headers={"X-API-Key": "test-secret"})
    assert response.status_code == 200
    assert response.json()["total_articles"] == 10
    assert len(response.json()["articles"]) == 10


def test_categories_route_is_not_shadowed_by_article_id(tmp_path, monkeypatch):
    monkeypatch.setattr(news_api, "API_KEY", "test-secret")
    report_path = tmp_path / "latest.json"
    report_path.write_text(json.dumps({"articles": [{"category": "AI"}]}), encoding="utf-8")
    monkeypatch.setattr(news_api, "LATEST_REPORT_PATH", report_path)
    client = TestClient(news_api.app)
    response = client.get("/api/v1/news/categories", headers={"X-API-Key": "test-secret"})
    assert response.status_code == 200
    assert response.json() == {"categories": ["AI"]}
