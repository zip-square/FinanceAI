from __future__ import annotations
from datetime import datetime, timezone
from app.config.settings import PROVIDER
from app.instruments.catalog import find_instrument
from app.providers.yfinance_provider import YFinanceProvider
from app.schemas import Quote, HistoryResponse, IndicatorResponse

_provider = YFinanceProvider()

def set_provider(provider) -> None:
    global _provider
    _provider = provider

def get_provider():
    return _provider

def get_history(symbol: str, period: str = "1y", interval: str = "1d") -> HistoryResponse:
    instrument = find_instrument(symbol)
    bars = _provider.history(instrument, period, interval)
    return HistoryResponse(instrument=instrument, interval=interval, bars=bars,
                           provider=_provider.name, retrieved_at=datetime.now(timezone.utc))

def get_quote(symbol: str) -> Quote:
    result = get_history(symbol, period="5d", interval="1d")
    latest = result.bars[-1]
    previous = result.bars[-2].close if len(result.bars) > 1 else None
    change = latest.close - previous if previous is not None else None
    pct = (change / previous * 100) if previous not in (None, 0) and change is not None else None
    return Quote(instrument=result.instrument, price=latest.close, currency=result.instrument.currency,
                 previous_close=previous, change=change, change_percent=pct,
                 timestamp=latest.timestamp, provider=result.provider,
                 data_status="delayed_or_unspecified" if result.provider == "yfinance" else "mock")

def get_indicators(symbol: str) -> IndicatorResponse:
    from app.analytics.indicators import calculate_indicators
    result = get_history(symbol, period="2y", interval="1d")
    values = calculate_indicators(result.bars)
    return IndicatorResponse(instrument=result.instrument, as_of=result.bars[-1].timestamp,
                             provider=result.provider,
                             data_status="delayed_or_unspecified" if result.provider == "yfinance" else "mock",
                             **values)

def get_overview() -> dict:
    return {"provider": _provider.name, "generated_at": datetime.now(timezone.utc),
            "coverage": {"asset_classes": ["equity", "index", "etf", "forex", "commodity", "crypto"],
                         "catalogue_instruments": 13},
            "data_disclaimer": "Quotes may be delayed or end-of-day. Provider does not guarantee real-time coverage."}
