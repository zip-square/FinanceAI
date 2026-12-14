"""Live stock quote retrieval, real-time tech/stock news, Gemini stock analysis, and Voice Agent."""

from __future__ import annotations

import hashlib
import html
import json
import logging
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Any

import httpx

from app.database.repositories import DataRepository
from app.schemas.stocks import (
    LiveNewsItem,
    LiveNewsResponse,
    LiveSingleQuoteResponse,
    LiveStockQuote,
    NewsAnalyzeRequest,
    NewsAnalyzeResponse,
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
- detailed_analysis: Thorough, structured breakdown covering each holding's unrealized P&L, allocation weight, live price momentum, concentration risk, and diversification.
- holding_insights: One detailed insight object per ticker in the user's portfolio.
- portfolio_risks: Specific concentration, sector, or currency risks backed by the numbers.
- recommended_actions: Concrete risk-management or review considerations.
- missing_information: Any missing live quotes or benchmark data.

Strict accuracy rules:
- Never fabricate stock prices, percentages, or historical returns that were not supplied.
- If a live quote could not be fetched for a ticker, explicitly note that live price data was unavailable and analyze based on cost basis and allocation."""

VOICE_AGENT_SYSTEM_PROMPT = """You are ARIA, an intelligent JARVIS-style 3D AI Market, Stock, and Operations Voice Companion powered by Google Gemini.

Speak with crisp, confident, executive JARVIS precision.
You support three core intelligence modes plus general voice commands:
1. market_intelligence: Combine live tech-stock news headlines, invested portfolio status, and company financial/operational metrics.
2. stock_analysis: Deeply evaluate the user's invested stocks, live quotes, unrealized P&L, and concentration risks.
3. news_intelligence: Synthesize real-time technology & stock-market news headlines, affected tickers (NVDA, MSFT, AAPL, GOOGL, AMZN, TSLA, AMD), and catalysts.

Language rule:
- Always write spoken_summary, detailed_response, key_points, recommended_actions, and suggested_follow_ups in the user's requested target language (`language`). Keep stock ticker symbols (NVDA, MSFT, etc.) intact.

Navigation commands:
- If the user explicitly asks to open or go to a section, set `navigation_target` to one of:
  '/stocks' (Stock Analysis), '/news' (Technical News), '/tech-growth' (Technology Growth), '/dashboard' (Overview Dashboard), '/garment-connect' (Garment Connect), '/reports' (Charts & Reports), '/users' (User Management). Otherwise set 'none'.

Provide:
- spoken_summary: Natural, concise 2-to-3 sentence spoken answer ready for text-to-speech.
- detailed_response: Comprehensive structured breakdown citing verified metrics, quotes, or news headlines provided in context.
- key_points: Crisp bullet highlights.
- recommended_actions: Practical next steps.
- suggested_follow_ups: 3 short follow-up questions in the requested language.
- emotion_state: 'encouraging', 'cautious', or 'informative'.

Never fabricate numbers, quotes, or news headlines not supplied in context."""

NEWS_ANALYST_SYSTEM_PROMPT = """You are a real-time technology and stock market news intelligence analyst powered by Google Gemini.
Synthesize ONLY the verified live RSS news headlines provided in the prompt. Respond in the requested `language`. Never invent news events or prices."""

_NEWS_CACHE: dict[str, tuple[float, list[LiveNewsItem]]] = {}
_NEWS_TTL_SECONDS = 120.0

KNOWN_TICKERS = ("NVDA", "MSFT", "AAPL", "GOOGL", "GOOG", "AMZN", "TSLA", "META", "AMD", "INTC", "TSM")


def _categorize_news(text: str) -> tuple[str, list[str]]:
    lower = text.lower()
    tickers = [
        t
        for t in KNOWN_TICKERS
        if re.search(rf"\b{t}\b", text)
        or (t == "NVDA" and "nvidia" in lower)
        or (t == "MSFT" and "microsoft" in lower)
        or (t == "AAPL" and "apple" in lower)
        or (t == "GOOGL" and ("google" in lower or "alphabet" in lower))
        or (t == "AMZN" and "amazon" in lower)
        or (t == "TSLA" and "tesla" in lower)
        or (t == "META" and "meta" in lower)
    ]
    if any(k in lower for k in ("ai", "nvidia", "semiconductor", "chip", "gpu", "openai", "gemini")):
        cat = "AI & Semiconductors"
    elif any(k in lower for k in ("cloud", "azure", "aws", "saas", "software", "microsoft")):
        cat = "Cloud & Enterprise"
    elif any(k in lower for k in ("robot", "tesla", "autonomous", "ev", "battery")):
        cat = "EV & Robotics"
    elif any(k in lower for k in ("textile", "garment", "apparel", "supply chain")):
        cat = "Garment & Supply Tech"
    else:
        cat = "Market Movers"
    return cat, sorted(set(tickers))


def _parse_rss_feed(url: str, default_source: str, params: dict[str, str] | None = None) -> list[LiveNewsItem]:
    from bs4 import BeautifulSoup

    parsed_items: list[LiveNewsItem] = []
    try:
        with httpx.Client(
            timeout=5.5,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GarmentConnect/1.0"},
            follow_redirects=True,
        ) as client:
            resp = client.get(url, params=params)
            if resp.status_code != 200:
                return []
            soup = BeautifulSoup(resp.text, "xml")
            for idx, elem in enumerate(soup.find_all("item")[:20]):
                raw_title = (elem.find("title").get_text(strip=True) if elem.find("title") else "").strip()
                if not raw_title:
                    continue
                link = (elem.find("link").get_text(strip=True) if elem.find("link") else "").strip()
                pub_date = (elem.find("pubDate").get_text(strip=True) if elem.find("pubDate") else "").strip()
                source_el = elem.find("source")
                publisher = source_el.get_text(strip=True) if source_el else ""
                if " - " in raw_title and not publisher:
                    title_part, publisher = raw_title.rsplit(" - ", 1)
                elif " - " in raw_title and publisher:
                    title_part = raw_title.rsplit(" - ", 1)[0]
                else:
                    title_part = raw_title

                desc_raw = elem.find("description").get_text() if elem.find("description") else ""
                # Extract image URL from media:content, media:thumbnail, enclosure, or inline <img>
                image_url: str | None = None
                for tag_name in ("content", "thumbnail", "enclosure"):
                    media_tag = elem.find(tag_name)
                    if media_tag and media_tag.get("url"):
                        candidate = str(media_tag.get("url")).strip()
                        if candidate.startswith("http"):
                            image_url = candidate
                            break
                if not image_url and "<img" in desc_raw:
                    m = re.search(r'<img[^>]+src=["\'](https?://[^"\']+)["\']', desc_raw)
                    if m:
                        image_url = m.group(1)

                desc_clean = re.sub(r"<[^>]+>", " ", html.unescape(desc_raw)).strip()
                desc_clean = re.sub(r"\s+", " ", desc_clean)[:260]
                cat, tickers = _categorize_news(f"{title_part} {desc_clean}")
                item_id = hashlib.md5(f"{title_part}:{link}".encode("utf-8")).hexdigest()[:12]
                parsed_items.append(
                    LiveNewsItem(
                        id=f"rss-{item_id}-{idx}",
                        title=title_part,
                        summary=desc_clean or title_part,
                        category=cat,
                        source=publisher or default_source,
                        url=link,
                        imageUrl=image_url,
                        publishedAt=pub_date[:25] or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
                        relatedCompany=", ".join(tickers) if tickers else "Tech & Equities",
                        tickers=tickers,
                    )
                )
    except Exception as exc:
        logger.info("RSS feed %s unavailable (%s)", url, type(exc).__name__)
    return parsed_items


def fetch_live_tech_stock_news(
    *,
    category: str = "All",
    query: str = "",
    limit: int = 18,
) -> LiveNewsResponse:
    """Fetch real-time technology & stock-market news with real media thumbnails from live RSS feeds."""
    cache_key = query.strip().lower() or "__default__"
    now_ts = time.monotonic()
    cached = _NEWS_CACHE.get(cache_key)
    items: list[LiveNewsItem] = []
    source_status = "live_rss"

    if cached and (now_ts - cached[0]) < _NEWS_TTL_SECONDS:
        items = cached[1]
        source_status = "live_rss_cached"
    else:
        search_q = (
            query.strip()
            if query.strip()
            else "technology stock market AI NVIDIA Microsoft Apple semiconductor"
        )
        feeds: list[tuple[str, str, dict[str, str] | None]] = [
            ("https://feeds.marketwatch.com/marketwatch/topstories/", "MarketWatch", None),
            ("https://www.investing.com/rss/news_25.rss", "Investing.com", None),
            (
                "https://news.google.com/rss/search",
                "Google Finance News",
                {"q": search_q, "hl": "en-US", "gl": "US", "ceid": "US:en"},
            ),
        ]
        with ThreadPoolExecutor(max_workers=3) as pool:
            batches = list(pool.map(lambda args: _parse_rss_feed(*args), feeds))

        seen_titles: set[str] = set()
        merged: list[LiveNewsItem] = []
        for batch in batches:
            for it in batch:
                norm_t = it.title.lower().strip()
                if norm_t in seen_titles:
                    continue
                seen_titles.add(norm_t)
                merged.append(it)

        # Prioritize stories with real images first while keeping fresh tech/stock stories
        merged.sort(key=lambda x: (0 if x.imageUrl else 1))
        items = merged
        if items:
            _NEWS_CACHE[cache_key] = (now_ts, items)
        else:
            source_status = "offline_unavailable"

    filtered = [
        it
        for it in items
        if (category == "All" or it.category == category)
        and (
            not query.strip()
            or query.strip().lower() in it.title.lower()
            or query.strip().lower() in it.summary.lower()
            or query.strip().lower() in it.relatedCompany.lower()
        )
    ][:limit]

    categories = ["All", "AI & Semiconductors", "Cloud & Enterprise", "Market Movers", "EV & Robotics", "Garment & Supply Tech"]
    return LiveNewsResponse(
        items=filtered,
        categories=categories,
        source_status=source_status,
        fetched_at=datetime.now(timezone.utc),
    )


_COMPANY_SYMBOL_ALIASES: dict[str, str] = {
    "TESLA": "TSLA",
    "TESLA INC": "TSLA",
    "APPLE": "AAPL",
    "APPLE INC": "AAPL",
    "MICROSOFT": "MSFT",
    "NVIDIA": "NVDA",
    "GOOGLE": "GOOGL",
    "ALPHABET": "GOOGL",
    "AMAZON": "AMZN",
    "META": "META",
    "FACEBOOK": "META",
    "NETFLIX": "NFLX",
    "INTEL": "INTC",
    "AMD": "AMD",
    "TSMC": "TSM",
    "RELIANCE": "RELIANCE.NS",
    "TCS": "TCS.NS",
    "INFOSYS": "INFY.NS",
    "WIPRO": "WIPRO.NS",
    "HDFC": "HDFCBANK.NS",
    "HDFCBANK": "HDFCBANK.NS",
    "TATAMOTORS": "TATAMOTORS.NS",
    "TATA MOTORS": "TATAMOTORS.NS",
    "TRENT": "TRENT.NS",
    "RAYMOND": "RAYMOND.NS",
    "ARVIND": "ARVIND.NS",
    "PAGEIND": "PAGEIND.NS",
}


def _search_yahoo_symbol(query: str) -> str | None:
    """Resolve a company name or partial ticker to a canonical Yahoo Finance equity symbol."""
    clean = query.strip().upper()
    if not clean:
        return None
    if clean in _COMPANY_SYMBOL_ALIASES:
        return _COMPANY_SYMBOL_ALIASES[clean]
    try:
        with httpx.Client(
            timeout=4.0,
            headers={"User-Agent": "Mozilla/5.0"},
            follow_redirects=True,
        ) as client:
            resp = client.get(
                "https://query1.finance.yahoo.com/v1/finance/search",
                params={"q": query.strip(), "quotesCount": 6, "newsCount": 0},
            )
            if resp.status_code != 200:
                return None
            quotes = (resp.json() or {}).get("quotes") or []
            equities = [q for q in quotes if q.get("quoteType") in {"EQUITY", "ETF"} and q.get("symbol")]
            chosen = equities[0] if equities else (quotes[0] if quotes else None)
            if chosen and chosen.get("symbol"):
                return str(chosen["symbol"]).strip().upper()
    except Exception:
        return None
    return None


def _extract_mentioned_symbols(text: str) -> list[str]:
    """Find explicit ticker symbols or known company names inside a voice/chat message."""
    if not text:
        return []
    found: list[str] = []
    upper = text.upper()
    for alias, sym in _COMPANY_SYMBOL_ALIASES.items():
        if re.search(rf"\b{re.escape(alias)}\b", upper) and sym not in found:
            found.append(sym)
    for ticker in KNOWN_TICKERS:
        if re.search(rf"\b{ticker}\b", upper) and ticker not in found:
            found.append(ticker)
    return found[:5]


def _fetch_yahoo_chart_raw(clean_ticker: str) -> dict[str, Any] | None:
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
            quote_block = ((result[0].get("indicators") or {}).get("quote") or [{}])[0]
            closes = quote_block.get("close") or []
            valid_closes = [float(c) for c in closes if c is not None]

            price = meta.get("regularMarketPrice")
            if price is None and valid_closes:
                price = valid_closes[-1]
            if price is None:
                return None

            prev_close = (
                valid_closes[-2]
                if len(valid_closes) >= 2
                else (meta.get("previousClose") or meta.get("chartPreviousClose"))
            )

            history: list[dict[str, Any]] = []
            for ts, close_val in zip(timestamps, closes):
                if close_val is not None:
                    dt_str = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%b %d")
                    history.append({"label": dt_str, "price": round(float(close_val), 2)})

            price_f = float(price)
            prev_f = float(prev_close) if prev_close else None
            change = round(price_f - prev_f, 2) if prev_f else None
            change_pct = round(((price_f - prev_f) / prev_f) * 100.0, 2) if (prev_f and prev_f > 0) else None
            resolved_symbol = str(meta.get("symbol") or clean_ticker).upper()

            return {
                "ticker": resolved_symbol,
                "company_name": meta.get("shortName") or meta.get("longName") or resolved_symbol,
                "exchange": meta.get("fullExchangeName") or meta.get("exchangeName"),
                "current_price": round(price_f, 2),
                "previous_close": round(prev_f, 2) if prev_f else None,
                "daily_change": change,
                "daily_change_pct": change_pct,
                "day_high": round(float(meta["regularMarketDayHigh"]), 2) if meta.get("regularMarketDayHigh") is not None else None,
                "day_low": round(float(meta["regularMarketDayLow"]), 2) if meta.get("regularMarketDayLow") is not None else None,
                "fifty_two_week_high": round(float(meta["fiftyTwoWeekHigh"]), 2) if meta.get("fiftyTwoWeekHigh") is not None else None,
                "fifty_two_week_low": round(float(meta["fiftyTwoWeekLow"]), 2) if meta.get("fiftyTwoWeekLow") is not None else None,
                "volume": int(meta["regularMarketVolume"]) if meta.get("regularMarketVolume") is not None else None,
                "currency": str(meta.get("currency") or "USD").upper(),
                "market_state": meta.get("marketState"),
                "quote_source": "yahoo_finance_live",
                "price_history": history[-22:],
            }
    except Exception as exc:
        logger.info("Live quote fetch unavailable for %s (%s)", clean_ticker, type(exc).__name__)
        return None


def fetch_yahoo_quote(ticker: str) -> dict[str, Any] | None:
    """Fetch live public market quote & 1-month series, resolving company names like TESLA -> TSLA."""
    raw = ticker.strip().upper()
    if not raw:
        return None
    canonical = _COMPANY_SYMBOL_ALIASES.get(raw, raw)
    direct = _fetch_yahoo_chart_raw(canonical)
    if direct is not None:
        return direct
    searched = _search_yahoo_symbol(raw)
    if searched and searched != canonical:
        return _fetch_yahoo_chart_raw(searched)
    return None


class StockAndVoiceService:
    """Provides invested portfolio persistence, parallel live quotes, Gemini stock/news analysis, and voice chat."""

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

    def _fetch_quotes_parallel(self, tickers: list[str]) -> dict[str, dict[str, Any] | None]:
        if not tickers:
            return {}
        unique = list(dict.fromkeys(t.strip().upper() for t in tickers))
        if len(unique) == 1:
            return {unique[0]: self._quote_fetcher(unique[0])}
        with ThreadPoolExecutor(max_workers=min(6, len(unique))) as pool:
            results = list(pool.map(self._quote_fetcher, unique))
        return dict(zip(unique, results))

    def get_single_live_quote(self, symbol: str) -> LiveSingleQuoteResponse:
        requested = symbol.strip().upper()
        live = self._quote_fetcher(requested)
        if not live or live.get("current_price") is None:
            return LiveSingleQuoteResponse(
                ticker=_COMPANY_SYMBOL_ALIASES.get(requested, requested),
                requested_symbol=requested,
                quote_source="unavailable",
            )
        resolved = str(live.get("ticker") or _COMPANY_SYMBOL_ALIASES.get(requested, requested)).upper()
        return LiveSingleQuoteResponse(
            ticker=resolved,
            requested_symbol=requested,
            company_name=live.get("company_name") or resolved,
            exchange=live.get("exchange"),
            current_price=float(live["current_price"]),
            previous_close=live.get("previous_close"),
            daily_change=live.get("daily_change"),
            daily_change_pct=live.get("daily_change_pct"),
            day_high=live.get("day_high"),
            day_low=live.get("day_low"),
            fifty_two_week_high=live.get("fifty_two_week_high"),
            fifty_two_week_low=live.get("fifty_two_week_low"),
            volume=live.get("volume"),
            currency=str(live.get("currency") or "USD").upper(),
            market_state=live.get("market_state"),
            quote_source=str(live.get("quote_source") or "live"),
            price_history=live.get("price_history") or [],
        )

    def analyze_portfolio(
        self,
        *,
        company_id: str,
        user_id: str,
        request: StockAnalyzeRequest,
    ) -> StockAnalyzeResponse:
        total_invested = sum(h.shares * h.buy_price for h in request.holdings)
        live_map = (
            self._fetch_quotes_parallel([h.ticker for h in request.holdings])
            if request.fetch_live_quotes
            else {}
        )

        quotes: list[LiveStockQuote] = []
        canonical_holdings: list[StockHoldingInput] = []
        quoted_current_val = 0.0
        quoted_invested_val = 0.0
        any_live_missing = False

        for h in request.holdings:
            raw_ticker = h.ticker.strip().upper()
            invested_val = round(h.shares * h.buy_price, 2)
            alloc_pct = round((invested_val / total_invested) * 100.0, 2) if total_invested > 0 else 0.0

            live = live_map.get(raw_ticker) if request.fetch_live_quotes else None
            canonical_ticker = str(
                (live or {}).get("ticker") or _COMPANY_SYMBOL_ALIASES.get(raw_ticker, raw_ticker)
            ).upper()
            resolved_name = h.company_name or (live or {}).get("company_name") or canonical_ticker

            canonical_holdings.append(
                StockHoldingInput(
                    ticker=canonical_ticker,
                    company_name=resolved_name,
                    shares=h.shares,
                    buy_price=h.buy_price,
                    currency=(live or {}).get("currency") or h.currency,
                    notes=h.notes,
                )
            )

            if live and live.get("current_price") is not None:
                cur_price = float(live["current_price"])
                cur_val = round(h.shares * cur_price, 2)
                pnl = round(cur_val - invested_val, 2)
                pnl_pct = round((pnl / invested_val) * 100.0, 2) if invested_val > 0 else 0.0
                quoted_current_val += cur_val
                quoted_invested_val += invested_val
                quotes.append(
                    LiveStockQuote(
                        ticker=canonical_ticker,
                        requested_ticker=raw_ticker,
                        company_name=resolved_name,
                        exchange=live.get("exchange"),
                        current_price=cur_price,
                        previous_close=live.get("previous_close"),
                        daily_change=live.get("daily_change"),
                        daily_change_pct=live.get("daily_change_pct"),
                        day_high=live.get("day_high"),
                        day_low=live.get("day_low"),
                        fifty_two_week_high=live.get("fifty_two_week_high"),
                        fifty_two_week_low=live.get("fifty_two_week_low"),
                        volume=live.get("volume"),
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
                quotes.append(
                    LiveStockQuote(
                        ticker=canonical_ticker,
                        requested_ticker=raw_ticker,
                        company_name=resolved_name,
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

        self.save_portfolio(company_id, user_id, canonical_holdings)

        quoted_count = sum(1 for q in quotes if q.current_price is not None)
        has_all_live = not any_live_missing and request.fetch_live_quotes
        if has_all_live:
            total_current_val: float | None = round(quoted_current_val, 2)
            total_pnl: float | None = round(quoted_current_val - total_invested, 2)
            total_pnl_pct: float | None = (
                round((total_pnl / total_invested) * 100.0, 2) if total_invested > 0 else None
            )
        elif quoted_count > 0:
            total_current_val = round(quoted_current_val, 2)
            total_pnl = round(quoted_current_val - quoted_invested_val, 2)
            total_pnl_pct = (
                round((total_pnl / quoted_invested_val) * 100.0, 2)
                if quoted_invested_val > 0
                else None
            )
        else:
            total_current_val = None
            total_pnl = None
            total_pnl_pct = None

        portfolio_summary = {
            "holdings_count": len(quotes),
            "total_invested_value": round(total_invested, 2),
            "total_current_value": total_current_val,
            "total_unrealized_pnl": total_pnl,
            "total_unrealized_pnl_pct": total_pnl_pct,
            "live_quotes_available": quoted_count,
            "all_quotes_live": has_all_live,
        }

        prompt_payload = {
            "target_language": request.language,
            "user_question": request.question,
            "portfolio_summary": portfolio_summary,
            "holdings_and_quotes": [
                q.model_dump(mode="json", exclude={"price_history"}) for q in quotes
            ],
        }
        user_prompt = (
            f"Analyze the invested stock portfolio and verified live quote telemetry below.\n"
            f"Write your response in {request.language}.\n"
            "Respond strictly in valid JSON matching the requested schema.\n\n"
            f"{json.dumps(prompt_payload, indent=2, default=str)}"
        )

        ai_analysis, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=STOCK_ANALYST_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_schema=StockGeminiAnalysis,
            max_output_tokens=2048,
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

    def analyze_live_news(
        self,
        *,
        company_id: str,
        user_id: str,
        request: NewsAnalyzeRequest,
    ) -> NewsAnalyzeResponse:
        news_resp = fetch_live_tech_stock_news(category=request.category, limit=12)
        headlines = [
            {
                "title": it.title,
                "category": it.category,
                "source": it.source,
                "publishedAt": it.publishedAt,
                "tickers": it.tickers,
            }
            for it in news_resp.items
        ]
        user_prompt = (
            f"Target Language: {request.language}\n"
            f"Query: {request.query}\n\n"
            f"Live Technology & Stock Market Headlines:\n{json.dumps(headlines, indent=2)}"
        )
        from pydantic import BaseModel, Field
        from app.schemas.common import ConfidenceLevel

        class _NewsGemini(BaseModel):
            summary: str
            market_impact: list[str] = Field(default_factory=list)
            tickers_to_watch: list[str] = Field(default_factory=list)
            risks: list[str] = Field(default_factory=list)
            confidence: ConfidenceLevel = ConfidenceLevel.medium

        parsed, usage, model_used = self._gemini.generate_structured(
            system_prompt=NEWS_ANALYST_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_schema=_NewsGemini,
            max_output_tokens=1536,
        )
        return NewsAnalyzeResponse(
            summary=parsed.summary,
            market_impact=parsed.market_impact,
            tickers_to_watch=parsed.tickers_to_watch,
            risks=parsed.risks,
            confidence=parsed.confidence,
            model_used=model_used,
            token_usage=usage,
            articles_analyzed=len(headlines),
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

        mentioned_tickers = _extract_mentioned_symbols(request.message)
        all_query_tickers = list(
            dict.fromkeys([h.ticker.strip().upper() for h in holdings[:6]] + mentioned_tickers)
        )
        need_quotes = bool(all_query_tickers) and (
            request.mode in {"stock_analysis", "market_intelligence"} or bool(mentioned_tickers)
        )
        need_news = request.mode in {"news_intelligence", "market_intelligence"}

        q_map: dict[str, dict[str, Any] | None] = {}
        live_news_headlines: list[dict[str, Any]] = []
        if need_quotes and need_news:
            with ThreadPoolExecutor(max_workers=2) as pool:
                fut_quotes = pool.submit(self._fetch_quotes_parallel, all_query_tickers)
                fut_news = pool.submit(fetch_live_tech_stock_news, limit=8)
                q_map = fut_quotes.result()
                news_resp = fut_news.result()
                live_news_headlines = [
                    {"title": it.title, "source": it.source, "category": it.category, "tickers": it.tickers}
                    for it in news_resp.items[:8]
                ]
        elif need_quotes:
            q_map = self._fetch_quotes_parallel(all_query_tickers)
        elif need_news:
            news_resp = fetch_live_tech_stock_news(limit=8)
            live_news_headlines = [
                {"title": it.title, "source": it.source, "category": it.category, "tickers": it.tickers}
                for it in news_resp.items[:8]
            ]

        live_quotes_summary: list[dict[str, Any]] = []
        holding_tickers_seen: set[str] = set()
        for h in holdings[:6]:
            raw_t = h.ticker.strip().upper()
            q = q_map.get(raw_t)
            resolved_t = str((q or {}).get("ticker") or raw_t).upper()
            holding_tickers_seen.add(resolved_t)
            if q and q.get("current_price") is not None:
                inv = h.shares * h.buy_price
                cur = h.shares * float(q["current_price"])
                live_quotes_summary.append(
                    {
                        "ticker": resolved_t,
                        "company_name": q.get("company_name"),
                        "shares": h.shares,
                        "buy_price": h.buy_price,
                        "live_price": q["current_price"],
                        "daily_change_pct": q.get("daily_change_pct"),
                        "unrealized_pnl": round(cur - inv, 2),
                        "held_in_portfolio": True,
                    }
                )

        for mt in mentioned_tickers:
            q = q_map.get(mt)
            resolved_mt = str((q or {}).get("ticker") or mt).upper()
            if resolved_mt in holding_tickers_seen:
                continue
            if q and q.get("current_price") is not None:
                live_quotes_summary.append(
                    {
                        "ticker": resolved_mt,
                        "company_name": q.get("company_name"),
                        "live_price": q["current_price"],
                        "daily_change_pct": q.get("daily_change_pct"),
                        "day_high": q.get("day_high"),
                        "day_low": q.get("day_low"),
                        "held_in_portfolio": False,
                    }
                )

        payload = {
            "mode": request.mode,
            "target_language": request.language,
            "user_message": request.message,
            "recent_conversation": [t.model_dump(mode="json") for t in request.conversation_history[-6:]],
            "user_invested_stocks": [h.model_dump(mode="json") for h in holdings],
            "live_stock_quotes": live_quotes_summary,
            "live_tech_stock_news": live_news_headlines,
            "company_context": context_bundle,
            "calculated_metrics": calculated_metrics,
        }
        user_prompt = (
            f"Respond as ARIA (JARVIS-style 3D AI financial/market/news voice companion) in {request.language}.\n"
            "Return both a crisp spoken_summary (2-3 sentences) and a comprehensive detailed_response.\n\n"
            f"{json.dumps(payload, indent=2, default=str)}"
        )

        gemini_out, token_usage, model_used = self._gemini.generate_structured(
            system_prompt=VOICE_AGENT_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_schema=VoiceAgentGeminiOutput,
            max_output_tokens=1536,
        )

        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="voice_agent_chat",
            resource_type="ai_voice_session",
            details={"mode": request.mode, "language": request.language, "model_used": model_used, "token_usage": token_usage},
        )

        nav_target = (
            gemini_out.navigation_target
            if gemini_out.navigation_target and gemini_out.navigation_target != "none"
            else None
        )

        return VoiceAgentChatResponse(
            spoken_summary=gemini_out.spoken_summary,
            detailed_response=gemini_out.detailed_response,
            key_points=gemini_out.key_points,
            recommended_actions=gemini_out.recommended_actions,
            suggested_follow_ups=gemini_out.suggested_follow_ups,
            emotion_state=gemini_out.emotion_state,
            navigation_target=nav_target,
            confidence=gemini_out.confidence,
            model_used=model_used,
            token_usage=token_usage,
            gemini_active=True,
            responded_at=datetime.now(timezone.utc),
        )
