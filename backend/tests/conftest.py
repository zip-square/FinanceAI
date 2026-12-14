"""Pytest fixtures for Garment Connect backend tests."""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import jwt
import pytest
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings
from app.database.repositories import DataRepository, InMemoryStore
from app.database.supabase import SupabaseManager
from app.dependencies import (
    get_gemini_service,
    get_in_memory_store,
    get_repository,
    get_supabase_manager,
)
from app.services.gemini_service import GeminiService
from main import create_app

TEST_JWT_SECRET = "test-super-secret-signing-key-at-least-32-bytes"
COMPANY_A_ID = "11111111-1111-1111-1111-111111111111"
COMPANY_B_ID = "22222222-2222-2222-2222-222222222222"
USER_ADMIN_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
USER_VIEWER_ID = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"
USER_WORKER_ID = "cccccccc-cccc-cccc-cccc-cccccccccccc"
USER_OTHER_ORG_ID = "dddddddd-dddd-dddd-dddd-dddddddddddd"


def make_hs256_token(
    user_id: str,
    *,
    email: str = "user@garmentconnect.test",
    secret: str = TEST_JWT_SECRET,
    expired: bool = False,
    audience: str = "authenticated",
) -> str:
    now = datetime.now(timezone.utc)
    exp = now - timedelta(minutes=5) if expired else now + timedelta(hours=1)
    payload = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": audience,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, secret, algorithm="HS256")


class MockGeminiClient:
    """Deterministic fake google-genai client returning valid structured JSON."""

    def __init__(self, payload_factory: Any = None) -> None:
        self.calls: list[dict[str, Any]] = []
        self._factory = payload_factory
        self.models = self

    def generate_content(self, *, model: str, contents: Any, config: Any) -> Any:
        self.calls.append({"model": model, "contents": contents, "config": config})
        schema = getattr(config, "response_schema", None)
        if callable(self._factory):
            text = self._factory(model=model, contents=contents, config=config)
        elif schema is not None and schema.__name__ == "FinancialAIInterpretation":
            text = (
                '{"executive_summary": "Net cash flow is positive across supplied weeks, with delayed payments concentrated at Coimbatore Yarn Co.",'
                '"supporting_metrics": ["Total incoming: 162000.0", "Delayed transactions: 4"],'
                '"identified_patterns": ["Repeated outgoing payment delays to Coimbatore Yarn Co."],'
                '"potential_risks": ["Supplier relationship disruption if payment delays persist."],'
                '"recommended_actions": ["Review AP approval cycle for Coimbatore Yarn Co."],'
                '"missing_information": ["Contractual net payment terms are not included in CSV."],'
                '"confidence": "medium"}'
            )
        elif schema is not None and schema.__name__ == "_GeminiDecisionPayload":
            text = (
                '{"summary": "Supplier payment delays are driven by recurring overdue settlements in yarn procurement.",'
                '"findings": ["Coimbatore Yarn Co shows a 100% delay rate across 3 payments."],'
                '"evidence": ["SYNTH-FIN-003, SYNTH-FIN-006, and SYNTH-FIN-011 settled 5 days after expected_date."],'
                '"recommendations": [{"problem": "Recurring yarn supplier payment delays",'
                '"supporting_evidence": ["3 delayed outgoing payments totaling 43800 USD"],'
                '"suggested_action": "Automate invoice verification 48h before expected_date",'
                '"expected_outcome": "Reduce late supplier payments by 50% over next 2 weeks",'
                '"priority": "high",'
                '"risks_and_limitations": ["Assumes sufficient working capital buffer"]}],'
                '"risks": ["Potential raw yarn delivery hold from supplier"],'
                '"missing_information": ["Bank clearing lag timestamps are not recorded."],'
                '"confidence": "high"}'
            )
        else:
            text = (
                '{"summary": "Verified operational and financial metrics reviewed.",'
                '"key_insights": ["Stitching department accounts for majority of turnaround delays."],'
                '"supporting_facts": ["3 of 5 orders completed within 24h SLA."],'
                '"assumptions": ["Current shift schedule remains unchanged."],'
                '"recommended_actions": ["Rebalance stitching line capacity."],'
                '"missing_information": ["Machine downtime logs not provided."],'
                '"confidence": "medium"}'
            )

        class _Usage:
            prompt_token_count = 120
            candidates_token_count = 85
            total_token_count = 205

        class _Resp:
            def __init__(self, body: str) -> None:
                self.text = body
                self.parsed = None
                self.function_calls = []
                self.usage_metadata = _Usage()

        return _Resp(text)


@pytest.fixture()
def test_settings() -> Settings:
    return Settings(
        ENVIRONMENT="test",
        GEMINI_API_KEY="test-gemini-key-not-real",
        GEMINI_MODEL="gemini-2.5-flash",
        SUPABASE_URL="",
        SUPABASE_JWT_SECRET=TEST_JWT_SECRET,
        FRONTEND_ORIGINS="http://localhost:5173",
    )


@pytest.fixture()
def memory_store() -> InMemoryStore:
    store = InMemoryStore()
    store.insert(
        "companies",
        {
            "id": COMPANY_A_ID,
            "name": "LoomCraft Textiles Pvt Ltd (Synthetic)",
            "industry_sector": "garment_textile",
            "country": "India",
            "base_currency": "USD",
            "objectives": ["Reduce 24h turnaround delays", "Automate supplier AP"],
        },
    )
    store.insert(
        "companies",
        {
            "id": COMPANY_B_ID,
            "name": "Other Garment Org (Synthetic)",
            "industry_sector": "garment_textile",
            "country": "Vietnam",
            "base_currency": "USD",
        },
    )
    store.insert("company_members", {"company_id": COMPANY_A_ID, "user_id": USER_ADMIN_ID, "role": "admin", "is_active": True})
    store.insert("company_members", {"company_id": COMPANY_A_ID, "user_id": USER_VIEWER_ID, "role": "viewer", "is_active": True})
    store.insert("company_members", {"company_id": COMPANY_A_ID, "user_id": USER_WORKER_ID, "role": "worker", "is_active": True})
    store.insert("company_members", {"company_id": COMPANY_B_ID, "user_id": USER_OTHER_ORG_ID, "role": "admin", "is_active": True})
    return store


@pytest.fixture()
def mock_gemini_client() -> MockGeminiClient:
    return MockGeminiClient()


@pytest.fixture()
def client(
    test_settings: Settings,
    memory_store: InMemoryStore,
    mock_gemini_client: MockGeminiClient,
) -> TestClient:
    app = create_app(settings_override=test_settings)
    supabase_mgr = SupabaseManager(test_settings)
    repo = DataRepository(supabase_manager=supabase_mgr, memory_store=memory_store)
    gemini_svc = GeminiService(settings=test_settings, client=mock_gemini_client)

    app.dependency_overrides[get_in_memory_store] = lambda: memory_store
    app.dependency_overrides[get_supabase_manager] = lambda: supabase_mgr
    app.dependency_overrides[get_repository] = lambda: repo
    app.dependency_overrides[get_gemini_service] = lambda: gemini_svc

    with TestClient(app) as tc:
        yield tc


@pytest.fixture()
def admin_headers() -> dict[str, str]:
    token = make_hs256_token(USER_ADMIN_ID, email="admin@loomcraft.test")
    return {"Authorization": f"Bearer {token}", "X-Company-ID": COMPANY_A_ID}


@pytest.fixture()
def viewer_headers() -> dict[str, str]:
    token = make_hs256_token(USER_VIEWER_ID, email="viewer@loomcraft.test")
    return {"Authorization": f"Bearer {token}", "X-Company-ID": COMPANY_A_ID}


@pytest.fixture()
def worker_headers() -> dict[str, str]:
    token = make_hs256_token(USER_WORKER_ID, email="worker@loomcraft.test")
    return {"Authorization": f"Bearer {token}", "X-Company-ID": COMPANY_A_ID}


@pytest.fixture()
def other_org_headers() -> dict[str, str]:
    token = make_hs256_token(USER_OTHER_ORG_ID, email="other@vietnamtex.test")
    return {"Authorization": f"Bearer {token}", "X-Company-ID": COMPANY_B_ID}
