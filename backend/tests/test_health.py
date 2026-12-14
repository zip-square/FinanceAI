"""Health check and OpenAPI documentation tests."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["service"] == "Garment Connect Intelligence API"
    assert body["database"]["configured"] is False
    assert body["database"]["status"] == "in_memory_fallback"
    assert body["ai"]["configured"] is True
    assert "gemini-2.5-flash" in body["ai"]["detail"]
    # Ensure no secrets are ever leaked in health response
    assert "test-gemini-key" not in str(body)


def test_openapi_swagger_schema_available(client: TestClient) -> None:
    docs_resp = client.get("/docs")
    assert docs_resp.status_code == 200
    schema_resp = client.get("/openapi.json")
    assert schema_resp.status_code == 200
    paths = schema_resp.json()["paths"]
    assert "/health" in paths
    assert "/api/v1/dashboard" in paths
    assert "/api/v1/financial/upload" in paths
    assert "/api/v1/decision-support" in paths
