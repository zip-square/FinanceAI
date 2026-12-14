from __future__ import annotations
from datetime import datetime, timezone
from app.schemas import Instrument, MarketBar

class YFinanceProvider:
    name = "yfinance"

    def history(self, instrument: Instrument, period: str = "1y", interval: str = "1d") -> list[MarketBar]:
        try:
            import yfinance as yf
        except ImportError as exc:
            raise RuntimeError("yfinance is not installed. Install the agent requirements.") from exc

        symbol = instrument.provider_symbol or instrument.symbol
        frame = yf.Ticker(symbol).history(period=period, interval=interval, auto_adjust=False)
        if frame is None or frame.empty:
            raise LookupError(f"No market data returned for symbol '{symbol}'. Check the symbol and provider coverage.")

        bars: list[MarketBar] = []
        for stamp, row in frame.iterrows():
            close = row.get("Close")
            if close is None:
                continue
            try:
                close_value = float(close)
            except (TypeError, ValueError):
                continue
            if close_value != close_value:
                continue
            ts = stamp.to_pydatetime() if hasattr(stamp, "to_pydatetime") else stamp
            if ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            bars.append(MarketBar(
                timestamp=ts,
                open=_number(row.get("Open")),
                high=_number(row.get("High")),
                low=_number(row.get("Low")),
                close=close_value,
                volume=_number(row.get("Volume")),
            ))
        if not bars:
            raise LookupError(f"No valid price bars returned for '{symbol}'.")
        return bars

def _number(value):
    try:
        number = float(value)
        return number if number == number else None
    except (TypeError, ValueError):
        return None
