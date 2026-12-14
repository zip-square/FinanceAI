"""Tests for invested stock portfolio, live Gemini stock analysis, and interactive voice agent."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.dependencies import get_stock_and_voice_service
from app.services.stock_service import StockAndVoiceService


def test_stock_portfolio_persistence_and_gemini_analysis(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    # Override quote fetcher & mock Gemini for deterministic portfolio math + structured output
    app = client.app
    from app.dependencies import get_context_service, get_gemini_service, get_portfolio_store, get_repository

    def _fake_quote(ticker: str) -> dict[str, Any] | None:
        if ticker == "NVDA":
            return {
                "ticker": "NVDA",
                "company_name": "NVIDIA Corp",
                "current_price": 150.0,
                "previous_close": 145.0,
                "daily_change": 5.0,
                "daily_change_pct": 3.45,
                "currency": "USD",
                "market_state": "REGULAR",
                "quote_source": "mock_live_quote",
                "price_history": [{"label": "Day 1", "price": 140.0}, {"label": "Day 2", "price": 150.0}],
            }
        return None

    class _FakeStockGemini:
        model_name = "gemini-2.5-flash"

        def generate_structured(self, *, system_prompt, user_prompt, response_schema, **kwargs):
            name = response_schema.__name__
            if name == "StockGeminiAnalysis":
                return (
                    response_schema(
                        executive_summary="Portfolio is concentrated in NVDA with +25% unrealized gain.",
                        detailed_analysis="NVDA shows strong unrealized appreciation from 120 to 150 USD; MSFT live quote was unavailable.",
                        holding_insights=[
                            {
                                "ticker": "NVDA",
                                "stance": "bullish",
                                "summary": "Up +25% vs buy price.",
                                "key_drivers": ["Live price 150 USD vs 120 USD cost basis"],
                                "risks": ["High single-stock concentration"],
                                "suggested_action": "Monitor position sizing",
                            }
                        ],
                        portfolio_risks=["Live quote unavailable for MSFT"],
                        recommended_actions=["Verify MSFT latest market close"],
                        missing_information=["MSFT live quote"],
                        confidence="medium",
                    ),
                    {"prompt_tokens": 100, "completion_tokens": 90, "total_tokens": 190},
                    "gemini-2.5-flash",
                )
            return (
                response_schema(
                    spoken_summary="Hello! I reviewed your portfolio and company cash flows. Your NVDA holding is up 25 percent.",
                    detailed_response="Detailed Gemini response covering NVDA (+25%) and your company telemetry.",
                    key_points=["NVDA unrealized gain +25%", "Portfolio saved"],
                    recommended_actions=["Review concentration risk"],
                    suggested_follow_ups=["What is my portfolio risk?"],
                    emotion_state="encouraging",
                    confidence="high",
                ),
                {"prompt_tokens": 80, "completion_tokens": 60, "total_tokens": 140},
                "gemini-2.5-flash",
            )

    portfolio_store: dict = {}

    def _override_service():
        from app.config import get_settings
        from app.database.repositories import DataRepository
        from app.database.supabase import SupabaseManager
        from app.services.context_service import ContextService

        repo = app.dependency_overrides[get_repository]()
        ctx = ContextService(repository=repo, settings=get_settings())
        return StockAndVoiceService(
            repository=repo,
            context_service=ctx,
            gemini_service=_FakeStockGemini(),
            quote_fetcher=_fake_quote,
            portfolio_store=portfolio_store,
        )

    app.dependency_overrides[get_stock_and_voice_service] = _override_service

    analyze_resp = client.post(
        "/api/v1/stocks/analyze",
        headers=admin_headers,
        json={
            "holdings": [
                {"ticker": "NVDA", "shares": 10, "buy_price": 120.0},
                {"ticker": "MSFT", "shares": 5, "buy_price": 400.0},
            ],
            "question": "Analyze my invested stocks",
            "fetch_live_quotes": True,
        },
    )
    assert analyze_resp.status_code == 200
    data = analyze_resp.json()["data"]
    assert data["portfolio_summary"]["holdings_count"] == 2
    assert data["portfolio_summary"]["total_invested_value"] == 3200.0
    assert data["portfolio_summary"]["live_quotes_available"] == 1
    assert data["quotes"][0]["unrealized_pnl"] == 300.0
    assert data["quotes"][0]["unrealized_pnl_pct"] == 25.0
    assert data["quotes"][1]["quote_source"] == "unavailable"
    assert "NVDA" in data["ai_analysis"]["executive_summary"]

    # Saved portfolio retrieval works
    port_resp = client.get("/api/v1/stocks/portfolio", headers=admin_headers)
    assert port_resp.status_code == 200
    assert len(port_resp.json()["data"]) == 2

    # Interactive Voice Agent endpoint works with detailed output + spoken summary
    voice_resp = client.post(
        "/api/v1/voice-agent/chat",
        headers=admin_headers,
        json={"message": "How are my invested stocks doing?", "mode": "stock_analysis"},
    )
    assert voice_resp.status_code == 200
    v = voice_resp.json()["data"]
    assert v["gemini_active"] is True
    assert v["emotion_state"] == "encouraging"
    assert "NVDA" in v["spoken_summary"]
    assert "Detailed Gemini response" in v["detailed_response"]
    assert len(v["suggested_follow_ups"]) >= 1


def test_live_tech_stock_news_and_gemini_news_analyze(
    client: TestClient, admin_headers: dict[str, str], monkeypatch
) -> None:
    from datetime import datetime, timezone
    from app.schemas.stocks import LiveNewsItem, LiveNewsResponse

    fake_news = LiveNewsResponse(
        items=[
            LiveNewsItem(
                id="rss-1",
                title="NVIDIA unveils next-gen AI inference chips boosting semiconductor stocks",
                summary="NVDA leads tech rally alongside MSFT cloud AI demand.",
                category="AI & Semiconductors",
                source="Reuters",
                url="https://example.com/nvda-chips",
                publishedAt="2026-12-14",
                relatedCompany="NVDA, MSFT",
                tickers=["NVDA", "MSFT"],
            )
        ],
        categories=["All", "AI & Semiconductors"],
        source_status="mock_rss",
        fetched_at=datetime.now(timezone.utc),
    )
    monkeypatch.setattr("app.api.stocks.fetch_live_tech_stock_news", lambda **kw: fake_news)
    monkeypatch.setattr("app.services.stock_service.fetch_live_tech_stock_news", lambda **kw: fake_news)

    live_resp = client.get("/api/v1/news/live", headers=admin_headers)
    assert live_resp.status_code == 200
    assert len(live_resp.json()["data"]["items"]) == 1
    assert "NVDA" in live_resp.json()["data"]["items"][0]["tickers"]

    app = client.app
    from app.config import get_settings
    from app.dependencies import get_repository
    from app.services.context_service import ContextService

    class _FakeNewsGemini:
        def generate_structured(self, *, system_prompt, user_prompt, response_schema, **kwargs):
            return (
                response_schema(
                    summary="Semiconductor and cloud AI headlines remain the primary tech market catalyst.",
                    market_impact=["NVDA and MSFT highlighted in AI chip demand coverage."],
                    tickers_to_watch=["NVDA", "MSFT"],
                    risks=["Supply chain tightness"],
                    confidence="medium",
                ),
                {"prompt_tokens": 50, "completion_tokens": 45, "total_tokens": 95},
                "gemini-3.1-flash-lite",
            )

    repo = app.dependency_overrides[get_repository]()
    app.dependency_overrides[get_stock_and_voice_service] = lambda: StockAndVoiceService(
        repository=repo,
        context_service=ContextService(repository=repo, settings=get_settings()),
        gemini_service=_FakeNewsGemini(),
    )

    ana_resp = client.post(
        "/api/v1/news/analyze",
        headers=admin_headers,
        json={"query": "Top AI stock news today", "category": "All"},
    )
    assert ana_resp.status_code == 200
    data = ana_resp.json()["data"]
    assert data["articles_analyzed"] == 1
    assert "NVDA" in data["tickers_to_watch"]
    assert data["model_used"] == "gemini-3.1-flash-lite"
