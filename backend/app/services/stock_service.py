"""Live stock quote retrieval, portfolio math, Gemini stock analysis, and Voice Agent service."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

import httpx

from app.database.repositories import DataRepository
from app.schemas.stocks import (
    LiveStockQuote,
    StockAnalyzeRequest,
    StockAnalyzeResponse,
    StockGeminiAnalysis,
    StockHoldingInput,
    VoiceAgentChatRequest,
    VoiceAgentChatResponse,
    VoiceAgentGeminiOutput,
)
from app.services.context_service import ContextService
from app.services.gemini_service import GeminiService

logger = logging.getLogger("garment_connect.stocks")

STOCK_ANALYST_SYSTEM_PROMPT = """You are an institutional-grade equity & portfolio intelligence analyst powered by Google Gemini.

Analyze ONLY the verified invested stock holdings, deterministic portfolio P&L calculations, and live market quote metrics supplied to you.

Provide:
- executive_summary: Clear concise overview of the portfolio's health and live market status.
- detailed_analysis: Thorough, structured, multi-point breakdown covering each holding's unrealized P&L, allocation weight, live price momentum (if available), concentration risk, and diversification.
- holding_insights: One detailed insight object per ticker in the user's portfolio.
- portfolio_risks: Specific concentration, sector, or currency risks backed by the numbers.
- recommended_actions: Concrete risk-management or review steps (framed as educational/analytical considerations, not guaranteed returns).
- missing_information: Any missing live quotes, target horizon, or benchmark data.

Strict accuracy rules:
- Never fabricate stock prices, percentages, or historical returns that were not supplied.
- If a live quote could not be fetched for a ticker, explicitly state that live price data was unavailable and analyze based on cost basis and allocation."""

VOICE_AGENT_SYSTEM_PROMPT = """You are ARIA, the interactive AI Financial & Operations Voice Assistant for Garment Connect (FinTechPulse).

You receive the user's spoken or typed question, recent conversation history, optional invested stock holdings, and verified organisation context (financial cash flows, cross-border movements, 24-hour operations turnaround, hygiene, and grants).

Provide:
- spoken_summary: A natural, warm, concise 2-to-3 sentence response optimized to be read aloud by a voice avatar.
- detailed_response: A comprehensive, well-structured detailed explanation with exact metrics, reasoning, and nuances from the supplied context.
- key_points: Crisp bullet highlights.
- recommended_actions: Practical next steps for the user.
- suggested_follow_ups: 3 short follow-up questions the user might ask next.
- emotion_state: 'encouraging' for positive progress, 'cautious' when risks/delays/missing data exist, or 'informative' otherwise.

Strict accuracy rules:
- Never invent financial figures, stock prices, grants, or operational records not supplied in context.
- If company datasets or stock holdings haven't been uploaded yet, clearly tell the user what to upload or enter and still help with general guidance."""


def fetch_yahoo_quote(ticker: str) -> dict[str, Any] | None:
    """Fetch real-time / delayed public market quote & 1-month daily series from Yahoo Finance chart API."""
    clean_ticker = ticker.strip().upper()
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_ticker}"
    try:
        with httpx.Client(
            timeout=5.0,
            headers={"User-Agent": "GarmentConnect/1.0"},
            follow_redirects=True,
        ) as client:
            resp = client.get(url, params={"range": "1mo", "interval": "1d"})
            if resp.status_code != 200:
                return None
            data = resp.json()
            result = (data.get("chart") or {}).get("result") or []
            if not result:
                return None
            meta = result[0].get("meta") or {}
            timestamps = result[0].get("timestamp") or []
            closes = (((result[0].get("indicators") or {}).get("quote") or [{}])[0]).get("close") or []

            price = meta.get("regularMarketPrice")
            prev_close = meta.get("chartPreviousClose") or meta.get("previousClose")
            if price is None and closes:
                valid_closes = [c for c in closes if c is not None]
                if valid_closes:
                    price = valid_closes[-1]

            history: list[dict[str, Any]] = []
            for ts, close_val in zip(timestamps, closes):
                if close_val is not None:
                    dt_str = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%b %d")
                    history.append({"label": dt_str, "price": round(float(close_val), 2)})

            if price is None:
                return None

            price_f = float(price)
            prev_f = float(prev_close) if prev_close else None
            change = round(price_f - prev_f, 2) if prev_f else None
            change_pct = round(((price_f - prev_f) / prev_f) * 100.0, 2) if (prev_f and prev_f > 0) else None

            return {
                "ticker": clean_ticker,
                "company_name": meta.get("shortName") or meta.get("longName") or clean_ticker,
                "current_price": round(price_f, 2),
                "previous_close": round(prev_f, 2) if prev_f else None,
                "daily_change": change,
                "daily_change_pct": change_pct,
                "currency": str(meta.get("currency") or "USD").upper(),
                "market_state": meta.get("marketState"),
                "quote_source": "yahoo_finance_live",
                "price_history": history[-22:],
            }
    except Exception as exc:
        logger.info("Live quote fetch unavailable for %s (%s)", clean_ticker, type(exc).__name__)
        return None


class StockAndVoiceService:
    """Provides invested portfolio persistence, live quote + Gemini stock analysis, and voice chat."""

    def __init__(
        self,
        repository: DataRepository,
        context_service: ContextService,
        gemini_service: GeminiService,
        quote_fetcher: Any = None,
        portfolio_store: dict[tuple[str, str], list[dict[str, Any]]] | None = None,
    ) -> None:
        self._repo = repository
        self._context = context_service
        self._gemini = gemini_service
        self._quote_fetcher = quote_fetcher or fetch_yahoo_quote
        self._portfolio_cache: dict[tuple[str, str], list[dict[str, Any]]] = (
            portfolio_store if portfolio_store is not None else {}
        )

    def get_portfolio(self, company_id: str, user_id: str) -> list[dict[str, Any]]:
        key = (company_id, user_id)
        if key in self._portfolio_cache:
            return list(self._portfolio_cache[key])
        # Check company metadata if stored
        comp = self._repo.get_company(company_id) or {}
        meta = comp.get("profile_metadata") or {}
        saved_map = meta.get("user_portfolios") or {}
        return list(saved_map.get(user_id) or [])

    def save_portfolio(
        self, company_id: str, user_id: str, holdings: list[StockHoldingInput]
    ) -> list[dict[str, Any]]:
        serialized = [h.model_dump(mode="json") for h in holdings]
        self._portfolio_cache[(company_id, user_id)] = serialized
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="stock_portfolio_updated",
            resource_type="stock_portfolio",
            details={"tickers": [h.ticker.upper() for h in holdings]},
        )
        return serialized

    def analyze_portfolio(
        self,
        *,
        company_id: str,
        user_id: str,
        request: StockAnalyzeRequest,
    ) -> StockAnalyzeResponse:
        # Persist user's invested stocks automatically
        self.save_portfolio(company_id, user_id, request.holdings)

        total_invested = sum(h.shares * h.buy_price for h in request.holdings)
        quotes: list[LiveStockQuote] = []
        total_current_val = 0.0
        any_live_missing = False

        for h in request.holdings:
            ticker = h.ticker.strip().upper()
            invested_val = round(h.shares * h.buy_price, 2)
            alloc_pct = round((invested_val / total_invested) * 100.0, 2) if total_invested > 0 else 0.0

            live = self._quote_fetcher(ticker) if request.fetch_live_quotes else None
            if live and live.get("current_price") is not None:
                cur_price = float(live["current_price"])
                cur_val = round(h.shares * cur_price, 2)
                pnl = round(cur_val - invested_val, 2)
                pnl_pct = round((pnl / invested_val) * 100.0, 2) if invested_val > 0 else 0.0
                total_current_val += cur_val
                quotes.append(
                    LiveStockQuote(
                        ticker=ticker,
                        company_name=h.company_name or live.get("company_name") or ticker,
                        current_price=cur_price,
                        previous_close=live.get("previous_close"),
                        daily_change=live.get("daily_change"),
                        daily_change_pct=live.get("daily_change_pct"),
                        currency=live.get("currency") or h.currency,
                        market_state=live.get("market_state"),
                        quote_source=str(live.get("quote_source") or "live"),
                        price_history=live.get("price_history") or [],
                        invested_value=invested_val,
                        current_value=cur_val,
                        unrealized_pnl=pnl,
                        unrealized_pnl_pct=pnl_pct,
                        allocation_pct=alloc_pct,
                        shares=h.shares,
                        buy_price=h.buy_price,
                    )
                )
            else:
                any_live_missing = True
                total_current_val += invested_val
                quotes.append(
                    LiveStockQuote(
                        ticker=ticker,
                        company_name=h.company_name or ticker,
                        current_price=None,
                        currency=h.currency,
                        quote_source="unavailable",
                        invested_value=invested_val,
                        current_value=None,
                        unrealized_pnl=None,
                        unrealized_pnl_pct=None,
                        allocation_pct=alloc_pct,
                        shares=h.shares,
                        buy_price=h.buy_price,
                    )
                )

        has_all_live = not any_live_missing and request.fetch_live_quotes
        total_pnl = round(total_current_val - total_invested, 2) if has_all_live else None
        total_pnl_pct = (
            round((total_pnl / total_invested) * 100.0, 2)
            if (total_pnl is not None and total_invested > 0)
            else None
        )

        portfolio_summary = {
            "holdings_count": len(quotes),
            "total_invested_value": round(total_invested, 2),
            "total_current_value": round(total_current_val, 2) if has_all_live else None,
            "total_unrealized_pnl": total_pnl,
            "total_unrealized_pnl_pct": total_pnl_pct,
            "live_quotes_available": sum(1 for q in quotes if q.current_price is not None),
        }

        prompt_payload = {
            "user_question": request.question,
            "portfolio_summary": portfolio_summary,
            "holdings_and_quotes": [
                q.model_dump(mode="json", exclude={"price_history"}) for q in quotes
            ],
        }
        user_prompt = (
            "Analyze the invested stock portfolio and verified quote telemetry below.\n"
            "Respond strictly in valid JSON matching the requested schema.\n\n"
            f"{json.dumps(prompt_payload, indent=2, default=str)}"
        )

        ai_analysis, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=STOCK_ANALYST_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_schema=StockGeminiAnalysis,
            max_output_tokens=3072,
        )

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="gemini_stock_analysis",
            resource_type="stock_portfolio",
            details={
                "tickers": [q.ticker for q in quotes],
                "model_used": model_used,
                "token_usage": token_usage,
            },
        )

        return StockAnalyzeResponse(
            portfolio_summary=portfolio_summary,
            quotes=quotes,
            ai_analysis=ai_analysis,
            model_used=model_used,
            token_usage=token_usage,
            analyzed_at=datetime.now(timezone.utc),
        )

    def voice_chat(
        self,
        *,
        company_id: str,
        user_id: str,
        request: VoiceAgentChatRequest,
    ) -> VoiceAgentChatResponse:
        context_bundle: dict[str, Any] = {}
        calculated_metrics: dict[str, Any] = {}
        if request.include_company_context:
            _, context_bundle, calculated_metrics = self._context.build_context(
                company_id=company_id,
                query=request.message,
                domain_hint="auto",
            )

        holdings = request.holdings or [
            StockHoldingInput.model_validate(h)
            for h in self.get_portfolio(company_id, user_id)
        ]

        payload = {
            "user_message": request.message,
            "recent_conversation": [t.model_dump(mode="json") for t in request.conversation_history[-8:]],
            "user_invested_stocks": [h.model_dump(mode="json") for h in holdings],
            "company_context": context_bundle,
            "calculated_metrics": calculated_metrics,
        }
        user_prompt = (
            "Respond to the user as ARIA, the interactive Garment Connect voice & financial AI assistant.\n"
            "Return both a natural spoken_summary (2-3 sentences) and a comprehensive detailed_response.\n\n"
            f"{json.dumps(payload, indent=2, default=str)}"
        )

        gemini_out, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=VOICE_AGENT_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_schema=VoiceAgentGeminiOutput,
            max_output_tokens=2048,
        )

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="voice_agent_chat",
            resource_type="ai_voice_session",
            details={"model_used": model_used, "token_usage": token_usage},
        )

        return VoiceAgentChatResponse(
            spoken_summary=gemini_out.spoken_summary,
            detailed_response=gemini_out.detailed_response,
            key_points=gemini_out.key_points,
            recommended_actions=gemini_out.recommended_actions,
            suggested_follow_ups=gemini_out.suggested_follow_ups,
            emotion_state=gemini_out.emotion_state,
            confidence=gemini_out.confidence,
            model_used=model_used,
            token_usage=token_usage,
            gemini_active=True,
            responded_at=datetime.now(timezone.utc),
        )
