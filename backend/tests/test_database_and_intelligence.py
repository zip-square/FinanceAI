"""Database connectivity, dashboard, economic indicators, research updates, and grants tests."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.config import Settings
from app.database.supabase import SupabaseManager

SAMPLE_DIR = Path(__file__).resolve().parents[1] / "sample_data"


def test_supabase_manager_health_check_mocked_client(monkeypatch) -> None:
    class _ExecResp:
        data = [{"id": "111"}]

    class _Query:
        def select(self, *_args: Any) -> "_Query":
            return self

        def limit(self, *_args: Any) -> "_Query":
            return self

        def execute(self) -> _ExecResp:
            return _ExecResp()

    class _FakeClient:
        def table(self, _name: str) -> _Query:
            return _Query()

    settings = Settings(
        ENVIRONMENT="test",
        SUPABASE_URL="https://demo.supabase.co",
        SUPABASE_ANON_KEY="anon-key-value",
        SUPABASE_SERVICE_ROLE_KEY="service-role-key-value",
    )
    mgr = SupabaseManager(settings)
    monkeypatch.setattr(mgr, "get_service_client", lambda: _FakeClient())
    health = mgr.check_health()
    assert health.configured is True
    assert health.connected is True
    assert health.mode == "supabase_postgres"


def test_grants_empty_returns_honest_explanation(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.get("/api/v1/grants", headers=admin_headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["total"] == 0
    assert data["grants"] == []
    assert "does not invent" in data["explanation"].lower()


def test_grants_matching_and_research_and_economic_indicators(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Import verified grant for India garment sector
    g_india = client.post(
        "/api/v1/grants",
        headers=admin_headers,
        json={
            "grant_name": "Textile Sustainability Upgrade Fund (Sample)",
            "funding_organisation": "Ministry of Textiles (Sample)",
            "eligibility": "Registered garment manufacturers with >= 50 employees",
            "sector": "garment_textile",
            "geographic_restrictions": "India",
            "funding_amount": "Up to $50,000 USD",
            "application_deadline": "2027-03-31",
            "official_source_url": "https://example.gov/textile-grant",
            "application_status": "open",
            "is_sample_data": True,
        },
    )
    assert g_india.status_code == 201

    # Import grant restricted to Germany only (should NOT match Company A in India)
    g_de = client.post(
        "/api/v1/grants",
        headers=admin_headers,
        json={
            "grant_name": "EU Green Mill Grant (Sample)",
            "funding_organisation": "EU Textile Board",
            "eligibility": "EU facilities only",
            "sector": "garment_textile",
            "geographic_restrictions": "Germany",
            "funding_amount": "EUR 100,000",
            "application_deadline": "2027-05-01",
            "official_source_url": "https://example.eu/green-mill",
            "is_sample_data": True,
        },
    )
    assert g_de.status_code == 201

    grants_resp = client.get("/api/v1/grants", headers=admin_headers)
    assert grants_resp.status_code == 200
    grants_data = grants_resp.json()["data"]
    assert grants_data["total"] == 1
    assert grants_data["grants"][0]["grant_name"] == "Textile Sustainability Upgrade Fund (Sample)"

    # Research updates
    res_create = client.post(
        "/api/v1/research/updates",
        headers=admin_headers,
        json={
            "title": "Waterless Dyeing Pilot Results in Cotton Mills (Sample)",
            "category": "sustainability",
            "summary": "Closed-loop CO2 dyeing reduces water usage by 80% in knitwear production.",
            "relevance_to_garments": "Applicable to cotton fabric procurement.",
            "source_name": "Textile Research Journal (Sample)",
            "source_url": "https://example.org/waterless-dyeing",
            "published_at": "2026-10-01",
            "tags": ["sustainability", "dyeing"],
            "is_sample_data": True,
        },
    )
    assert res_create.status_code == 201
    res_list = client.get("/api/v1/research/updates", headers=admin_headers)
    assert res_list.status_code == 200
    assert res_list.json()["data"]["total"] == 1
    assert res_list.json()["data"]["updates"][0]["is_sample_data"] is True

    # Economic indicators
    econ_list = client.get("/api/v1/economic-indicators", headers=admin_headers)
    assert econ_list.status_code == 200
    assert econ_list.json()["data"]["total"] == 0


def test_dashboard_aggregates_all_domains(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_bytes = (SAMPLE_DIR / "financial_transactions.csv").read_bytes()
    client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("financial_transactions.csv", csv_bytes, "text/csv")},
    )
    resp = client.get("/api/v1/dashboard", headers=admin_headers)
    assert resp.status_code == 200
    dash = resp.json()["data"]
    assert dash["company_name"] == "LoomCraft Textiles Pvt Ltd (Synthetic)"
    assert dash["financial_overview"]["transaction_count"] == 12
    assert len(dash["recent_alerts"]) >= 1


def test_operations_csv_upload_populates_turnaround(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    ops_bytes = (SAMPLE_DIR / "operations_data.csv").read_bytes()
    upload_resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        data={"dataset_type": "operations_data", "is_sample_data": "true"},
        files={"file": ("operations_data.csv", ops_bytes, "text/csv")},
    )
    assert upload_resp.status_code == 200
    assert upload_resp.json()["data"]["quality_report"]["valid_rows_count"] == 5

    ta_resp = client.get("/api/v1/operations/turnaround", headers=admin_headers)
    assert ta_resp.status_code == 200
    ta = ta_resp.json()["data"]
    assert ta["total_orders"] == 5
    assert ta["within_24h_count"] == 3
    assert ta["delayed_orders_count"] == 2


def test_supabase_repository_query_path_with_mocked_client(monkeypatch) -> None:
    from app.database.repositories import DataRepository

    class _Resp:
        def __init__(self, data: Any) -> None:
            self.data = data

    class _TableQuery:
        def __init__(self, table: str) -> None:
            self.table = table
            self.inserted: list[dict[str, Any]] = []

        def select(self, *_args: Any) -> "_TableQuery":
            return self

        def eq(self, *_args: Any) -> "_TableQuery":
            return self

        def gte(self, *_args: Any) -> "_TableQuery":
            return self

        def lte(self, *_args: Any) -> "_TableQuery":
            return self

        def order(self, *_args: Any, **_kwargs: Any) -> "_TableQuery":
            return self

        def limit(self, *_args: Any) -> "_TableQuery":
            return self

        def insert(self, payload: Any) -> "_TableQuery":
            self.inserted = payload if isinstance(payload, list) else [payload]
            return self

        def execute(self) -> _Resp:
            if self.inserted:
                return _Resp(self.inserted)
            return _Resp([{"id": "comp-1", "name": "Mock Supabase Co"}])

    class _FakeSupabaseClient:
        def table(self, name: str) -> _TableQuery:
            return _TableQuery(name)

    settings = Settings(
        ENVIRONMENT="test",
        SUPABASE_URL="https://demo.supabase.co",
        SUPABASE_ANON_KEY="anon-key",
        SUPABASE_SERVICE_ROLE_KEY="service-key",
    )
    mgr = SupabaseManager(settings)
    monkeypatch.setattr(mgr, "get_service_client", lambda: _FakeSupabaseClient())
    monkeypatch.setattr(mgr, "get_user_client", lambda _tok: _FakeSupabaseClient())

    repo = DataRepository(supabase_manager=mgr)
    assert repo.uses_supabase is True
    comp = repo.get_company("comp-1", access_token="user-jwt")
    assert comp is not None and comp["name"] == "Mock Supabase Co"
    saved = repo.save_time_box_task(
        "comp-1",
        {"task_name": "Stitch check", "assigned_team": "QA", "completion_status": "pending"},
    )
    assert saved["company_id"] == "comp-1"
