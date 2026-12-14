"""Financial calculations, weekly aggregation, cross-border analytics, and AI interpretation tests."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

SAMPLE_DIR = Path(__file__).resolve().parents[1] / "sample_data"


def test_financial_weekly_and_supplier_and_outlier_calculations(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_bytes = (SAMPLE_DIR / "financial_transactions.csv").read_bytes()
    upload_resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        data={"dataset_type": "financial_transactions", "is_sample_data": "true"},
        files={"file": ("financial_transactions.csv", csv_bytes, "text/csv")},
    )
    assert upload_resp.status_code == 200

    weekly_resp = client.get("/api/v1/financial/weekly", headers=admin_headers)
    assert weekly_resp.status_code == 200
    payload = weekly_resp.json()["data"]
    metrics = payload["overall_metrics"]

    # Incoming: 48500 + 52000 + 61500 = 162000.0
    assert metrics["total_incoming"] == 162000.0
    # Outgoing includes EUR 6100 * 1.08 = 6588.0
    assert metrics["total_outgoing"] > 250000.0
    assert metrics["net_cash_flow"] == round(metrics["total_incoming"] - metrics["total_outgoing"], 2)
    assert metrics["delayed_transactions_count"] == 4
    assert len(payload["weeks"]) == 3

    # Verify unusual transaction detection flags the 167500 machinery purchase without calling it fraud
    outlier_ids = [u["transaction_id"] for u in metrics["unusual_patterns"]]
    assert "SYNTH-FIN-010" in outlier_ids
    for pattern in metrics["unusual_patterns"]:
        assert "not fraud proof" in pattern["reason"].lower()

    # Supplier trend flags Coimbatore Yarn Co (3/3 delayed = 100%)
    yarn_co = next(s for s in metrics["supplier_trends"] if "Coimbatore Yarn" in s["supplier"])
    assert yarn_co["delay_rate_pct"] == 100.0
    assert yarn_co["attention_needed"] is True


def test_cross_border_analysis_and_fx_difference(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Seed a verified EUR exchange-rate indicator first
    ind_resp = client.post(
        "/api/v1/economic-indicators",
        headers=admin_headers,
        json={
            "indicator_name": "EUR/USD Reference Rate",
            "category": "exchange_rate",
            "country": "Germany",
            "period_date": "2026-10-15",
            "value": 1.05,
            "unit": "EUR/USD",
            "source_name": "European Central Bank (Synthetic Test)",
            "is_sample_data": True,
        },
    )
    assert ind_resp.status_code == 201

    cb_bytes = (SAMPLE_DIR / "cross_border_movements.csv").read_bytes()
    upload_resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        data={"dataset_type": "cross_border_movements", "is_sample_data": "true"},
        files={"file": ("cross_border_movements.csv", cb_bytes, "text/csv")},
    )
    assert upload_resp.status_code == 200

    cb_resp = client.get("/api/v1/financial/cross-border", headers=admin_headers)
    assert cb_resp.status_code == 200
    cb = cb_resp.json()["data"]
    assert cb["total_movements"] == 9
    assert len(cb["top_destination_countries"]) >= 4
    top_names = [c["country"] for c in cb["top_destination_countries"][:2]]
    assert "Vietnam" in top_names and "Bangladesh" in top_names
    assert len(cb["weekly_international_changes"]) == 3
    assert len(cb["exchange_rate_differences"]) == 1
    assert cb["exchange_rate_differences"][0]["currency"] == "EUR"


def test_financial_analyze_endpoint_with_mocked_gemini(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_bytes = (SAMPLE_DIR / "financial_transactions.csv").read_bytes()
    client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("financial_transactions.csv", csv_bytes, "text/csv")},
    )

    resp = client.post(
        "/api/v1/financial/analyze",
        headers=admin_headers,
        json={"question": "Summarize supplier delays and cash flow risks.", "save_report": True},
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["report_id"] is not None
    assert data["calculated_metrics"]["transaction_count"] == 12
    assert "Coimbatore Yarn Co" in data["ai_interpretation"]["executive_summary"]
