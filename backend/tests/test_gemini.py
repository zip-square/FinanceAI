"""Gemini AI integration tests using mocked google-genai responses."""

from __future__ import annotations

from typing import Any

import pytest
from google.genai import types
from pydantic import BaseModel

from app.config import Settings
from app.services.gemini_service import GeminiService
from app.utils.error_handlers import ExternalServiceError, RateLimitError


class _DemoSchema(BaseModel):
    summary: str
    score: int


def test_gemini_reads_model_from_settings_and_parses_structured_output() -> None:
    captured: dict[str, Any] = {}

    class _Usage:
        prompt_token_count = 40
        candidates_token_count = 20
        total_token_count = 60

    class _FakeResp:
        text = '{"summary": "Verified output", "score": 95}'
        parsed = None
        function_calls = []
        usage_metadata = _Usage()

    class _FakeModels:
        def generate_content(self, *, model: str, contents: Any, config: Any) -> Any:
            captured["model"] = model
            return _FakeResp()

    class _FakeClient:
        models = _FakeModels()

    settings = Settings(ENVIRONMENT="test", GEMINI_MODEL="gemini-2.5-pro")
    svc = GeminiService(settings=settings, client=_FakeClient())
    parsed, usage, model_used = svc.generate_structured(
        system_prompt="sys",
        user_prompt="usr",
        response_schema=_DemoSchema,
    )
    assert model_used == "gemini-2.5-pro"
    assert captured["model"] == "gemini-2.5-pro"
    assert parsed.summary == "Verified output"
    assert parsed.score == 95
    assert usage["total_tokens"] == 60


def test_gemini_function_calling_round_trip() -> None:
    call_count = {"n": 0}

    class _FC:
        name = "lookup_metric"
        args = {"metric": "delay_rate"}

    class _Content:
        pass

    class _Candidate:
        content = _Content()

    class _Usage:
        prompt_token_count = 10
        candidates_token_count = 5
        total_token_count = 15

    class _FakeModels:
        def generate_content(self, *, model: str, contents: Any, config: Any) -> Any:
            call_count["n"] += 1
            if call_count["n"] == 1:
                class _FirstResp:
                    text = ""
                    parsed = None
                    function_calls = [_FC()]
                    candidates = [_Candidate()]
                    usage_metadata = _Usage()
                return _FirstResp()

            class _SecondResp:
                text = '{"summary": "Delay rate is 25%", "score": 25}'
                parsed = None
                function_calls = []
                usage_metadata = _Usage()
            return _SecondResp()

    class _FakeClient:
        models = _FakeModels()

    settings = Settings(ENVIRONMENT="test", GEMINI_MODEL="gemini-2.5-flash")
    svc = GeminiService(settings=settings, client=_FakeClient())
    decl = [
        types.FunctionDeclaration(
            name="lookup_metric",
            description="Lookup verified metric",
            parameters=types.Schema(type=types.Type.OBJECT, properties={}),
        )
    ]
    invoked = {"called": False}

    def _handler(metric: str) -> dict[str, Any]:
        invoked["called"] = True
        return {"metric": metric, "value": 25}

    parsed, usage, _ = svc.generate_structured(
        system_prompt="sys",
        user_prompt="usr",
        response_schema=_DemoSchema,
        tool_declarations=decl,
        tool_handlers={"lookup_metric": _handler},
    )
    assert invoked["called"] is True
    assert call_count["n"] == 2
    assert parsed.score == 25
    assert usage["total_tokens"] == 30


def test_gemini_retries_rate_limit_then_raises_rate_limit_error(monkeypatch) -> None:
    monkeypatch.setattr("app.services.gemini_service.time.sleep", lambda _s: None)
    attempts = {"count": 0}

    class _FakeModels:
        def generate_content(self, **kwargs: Any) -> Any:
            attempts["count"] += 1
            raise RuntimeError("429 RESOURCE_EXHAUSTED rate limit exceeded")

    class _FakeClient:
        models = _FakeModels()

    settings = Settings(ENVIRONMENT="test", GEMINI_MAX_RETRIES=2)
    svc = GeminiService(settings=settings, client=_FakeClient())
    with pytest.raises(RateLimitError):
        svc.generate_structured(
            system_prompt="sys",
            user_prompt="usr",
            response_schema=_DemoSchema,
        )
    assert attempts["count"] == 2


def test_gemini_invalid_json_raises_external_service_error() -> None:
    class _FakeResp:
        text = "not-valid-json"
        parsed = None
        function_calls = []
        usage_metadata = None

    class _FakeModels:
        def generate_content(self, **kwargs: Any) -> Any:
            return _FakeResp()

    class _FakeClient:
        models = _FakeModels()

    svc = GeminiService(settings=Settings(ENVIRONMENT="test"), client=_FakeClient())
    with pytest.raises(ExternalServiceError):
        svc.generate_structured(
            system_prompt="sys",
            user_prompt="usr",
            response_schema=_DemoSchema,
        )


def test_gemini_missing_api_key_raises_error() -> None:
    svc = GeminiService(settings=Settings(ENVIRONMENT="test", GEMINI_API_KEY=None))
    with pytest.raises(ExternalServiceError):
        svc.generate_structured(
            system_prompt="sys",
            user_prompt="usr",
            response_schema=_DemoSchema,
        )
