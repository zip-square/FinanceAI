"""Authentication, RBAC authorisation, and organisation-level isolation tests."""

from __future__ import annotations

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.config import Settings
from app.security.authentication import SupabaseJWTVerifier
from tests.conftest import (
    COMPANY_A_ID,
    COMPANY_B_ID,
    USER_ADMIN_ID,
    USER_OTHER_ORG_ID,
    make_hs256_token,
)


def test_missing_auth_header_returns_401(client: TestClient) -> None:
    resp = client.get("/api/v1/dashboard")
    assert resp.status_code == 401
    assert resp.json()["error_code"] == "AUTHENTICATION_FAILED"


def test_expired_token_returns_401(client: TestClient) -> None:
    expired = make_hs256_token(USER_ADMIN_ID, expired=True)
    resp = client.get(
        "/api/v1/dashboard",
        headers={"Authorization": f"Bearer {expired}", "X-Company-ID": COMPANY_A_ID},
    )
    assert resp.status_code == 401
    assert "expired" in resp.json()["detail"].lower()


def test_invalid_signature_returns_401(client: TestClient) -> None:
    bad_token = make_hs256_token(USER_ADMIN_ID, secret="wrong-secret-key-not-valid-at-all")
    resp = client.get(
        "/api/v1/dashboard",
        headers={"Authorization": f"Bearer {bad_token}", "X-Company-ID": COMPANY_A_ID},
    )
    assert resp.status_code == 401


def test_alg_none_token_rejected(client: TestClient) -> None:
    unsigned = jwt.encode({"sub": USER_ADMIN_ID, "exp": 9999999999}, key=None, algorithm="none")
    resp = client.get(
        "/api/v1/dashboard",
        headers={"Authorization": f"Bearer {unsigned}", "X-Company-ID": COMPANY_A_ID},
    )
    assert resp.status_code == 401


def test_asymmetric_jwks_verification_supported(monkeypatch) -> None:
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_key = private_key.public_key()
    token = jwt.encode(
        {
            "sub": USER_ADMIN_ID,
            "email": "jwks@garment.test",
            "aud": "authenticated",
            "exp": 9999999999,
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-kid-1"},
    )

    class _FakeKey:
        key = public_key

    class _FakeJWKClient:
        def get_signing_key_from_jwt(self, _tok: str):
            return _FakeKey()

    settings = Settings(ENVIRONMENT="test", SUPABASE_URL="https://demo.supabase.co")
    verifier = SupabaseJWTVerifier(settings)
    monkeypatch.setattr(verifier, "_get_jwk_client", lambda: _FakeJWKClient())

    user = verifier.verify_token(token)
    assert user.user_id == USER_ADMIN_ID
    assert user.email == "jwks@garment.test"


def test_rbac_viewer_cannot_trigger_ai_analysis_or_upload(
    client: TestClient, viewer_headers: dict[str, str]
) -> None:
    resp = client.post(
        "/api/v1/decision-support",
        headers=viewer_headers,
        json={"query": "Why are payments delayed?"},
    )
    assert resp.status_code == 403
    assert resp.json()["error_code"] == "FORBIDDEN"


def test_rbac_worker_can_submit_feedback_but_cannot_read_financials(
    client: TestClient, worker_headers: dict[str, str]
) -> None:
    fin_resp = client.get("/api/v1/financial/weekly", headers=worker_headers)
    assert fin_resp.status_code == 403

    fb_resp = client.post(
        "/api/v1/operations/worker-feedback",
        headers=worker_headers,
        json={
            "feedback_date": "2026-10-22",
            "department": "Stitching",
            "satisfaction_score": 4.0,
            "feedback_category": "ventilation",
            "comments": "Cooling improved this week.",
            "is_anonymous": True,
        },
    )
    assert fb_resp.status_code == 201


def test_cross_organisation_isolation_enforced(
    client: TestClient,
    admin_headers: dict[str, str],
    other_org_headers: dict[str, str],
) -> None:
    # Admin of Company A tries to access Company B by forging X-Company-ID
    forged_headers = {
        "Authorization": admin_headers["Authorization"],
        "X-Company-ID": COMPANY_B_ID,
    }
    resp = client.get("/api/v1/dashboard", headers=forged_headers)
    assert resp.status_code == 403
    assert resp.json()["error_code"] == "FORBIDDEN"

    # Admin of Company B cannot see Company A's data when querying Company B
    other_token = make_hs256_token(USER_OTHER_ORG_ID)
    assert (
        client.get(
            "/api/v1/dashboard",
            headers={"Authorization": f"Bearer {other_token}", "X-Company-ID": COMPANY_A_ID},
        ).status_code
        == 403
    )


def test_auth_me_returns_verified_memberships(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.get("/api/v1/auth/me", headers=admin_headers)
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["user_id"] == USER_ADMIN_ID
    assert data["active_company_id"] == COMPANY_A_ID
    assert data["active_role"] == "admin"
    assert len(data["memberships"]) == 1


def test_bootstrap_org_for_new_authenticated_user(client: TestClient) -> None:
    new_user_id = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"
    token = make_hs256_token(new_user_id, email="founder@newmill.test")
    resp = client.post(
        "/api/v1/auth/bootstrap-org",
        headers={"Authorization": f"Bearer {token}"},
        json={"company_name": "Tiruppur Knitwear Mill", "country": "India", "base_currency": "USD"},
    )
    assert resp.status_code == 201
    data = resp.json()["data"]
    assert data["created"] is True
    assert data["role"] == "owner"
    assert data["company_name"] == "Tiruppur Knitwear Mill"

    # Subsequent call is idempotent and returns existing org
    resp2 = client.post(
        "/api/v1/auth/bootstrap-org",
        headers={"Authorization": f"Bearer {token}"},
        json={"company_name": "Another Name"},
    )
    assert resp2.status_code == 201
    assert resp2.json()["data"]["created"] is False
    assert resp2.json()["data"]["company_id"] == data["company_id"]


def test_user_management_strictly_admin_only(
    client: TestClient,
    admin_headers: dict[str, str],
    viewer_headers: dict[str, str],
    worker_headers: dict[str, str],
) -> None:
    # Non-admins cannot view or modify users
    assert client.get("/api/v1/users", headers=viewer_headers).status_code == 403
    assert client.get("/api/v1/users", headers=worker_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/users",
            headers=viewer_headers,
            json={"email": "new@test.io", "role": "analyst"},
        ).status_code
        == 403
    )

    # Admin can list, add, update, and remove organisation members
    list_resp = client.get("/api/v1/users", headers=admin_headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()["data"]) >= 1

    add_resp = client.post(
        "/api/v1/users",
        headers=admin_headers,
        json={"name": "Priya Nair", "email": "priya@loomcraft.test", "role": "Analyst"},
    )
    assert add_resp.status_code == 201
    member_id = add_resp.json()["data"]["id"]

    upd_resp = client.put(
        f"/api/v1/users/{member_id}",
        headers=admin_headers,
        json={"role": "Manager", "status": "Inactive"},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["data"]["role"] == "Manager"
    assert upd_resp.json()["data"]["status"] == "Inactive"

    del_resp = client.delete(f"/api/v1/users/{member_id}", headers=admin_headers)
    assert del_resp.status_code == 200


def test_auth_register_confirmed_user_bypasses_email_limit(
    client: TestClient, monkeypatch
) -> None:
    from pydantic import SecretStr
    from app.config import Settings, get_settings

    class _FakeResp:
        def __init__(self, status_code: int, body: dict) -> None:
            self.status_code = status_code
            self._body = body
            self.content = b"{}"

        def json(self) -> dict:
            return self._body

    calls: list[tuple[str, dict]] = []

    class _FakeClient:
        def __init__(self, *args, **kwargs) -> None:
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args) -> None:
            pass

        def post(self, url: str, headers: dict, json: dict) -> _FakeResp:
            calls.append((url, json))
            if "/admin/users" in url:
                return _FakeResp(201, {"id": "user-123", "email": json["email"]})
            return _FakeResp(
                200,
                {
                    "access_token": "tok-abc",
                    "refresh_token": "ref-xyz",
                    "user": {"id": "user-123", "email": json["email"]},
                },
            )

    monkeypatch.setattr("app.api.dashboard.httpx.Client", _FakeClient)
    test_settings = Settings(
        SUPABASE_URL="https://example.supabase.co",
        SUPABASE_ANON_KEY=SecretStr("anon-test-key"),
        SUPABASE_SERVICE_ROLE_KEY=SecretStr("service-role-test-key"),
        ENVIRONMENT="test",
    )
    client.app.dependency_overrides[get_settings] = lambda: test_settings

    resp = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Meera Textiles",
            "email": "meera@loomcraft.test",
            "password": "StrongPassword123",
            "company_name": "LoomCraft Knitwear",
        },
    )
    assert resp.status_code == 201
    data = resp.json()["data"]
    assert data["access_token"] == "tok-abc"
    assert calls[0][1]["email_confirm"] is True
