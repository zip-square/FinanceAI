"""Decision Support System and /api/v1/ai/analyze tests."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

SAMPLE_DIR = Path(__file__).resolve().parents[1] / "sample_data"


def test_decision_support_insufficient_data_returns_honest_low_confidence(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.post(
        "/api/v1/decision-support",
        headers=admin_headers,
        json={"query": "Why are our supplier payments getting delayed?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["confidence"] == "low"
    assert body["findings"] == []
    assert len(body["missing_information"]) >= 1
    assert "insufficient" in body["summary"].lower()


def test_decision_support_with_verified_data_and_persistence(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_bytes = (SAMPLE_DIR / "financial_transactions.csv").read_bytes()
    client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("financial_transactions.csv", csv_bytes, "text/csv")},
    )

    resp = client.post(
        "/api/v1/decision-support",
        headers=admin_headers,
        json={
            "query": "Why are our supplier payments getting delayed, and what actions should management take?",
            "save_report": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["domain_analyzed"] == "financial"
    assert body["confidence"] == "high"
    assert body["report_id"] is not None
    assert len(body["recommendations"]) == 1
    assert body["recommendations"][0]["priority"] == "high"
    assert "management retains final decision-making authority" in body["management_authority_note"].lower()


def test_ai_analyze_endpoint(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.post(
        "/api/v1/ai/analyze",
        headers=admin_headers,
        json={
            "module": "operations",
            "prompt": "Identify production turnaround bottlenecks.",
            "save_report": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["module"] == "operations"
    assert data["model_used"] == "gemini-2.5-flash"
    assert data["token_usage"]["total_tokens"] == 205
    assert data["report_id"] is not None
