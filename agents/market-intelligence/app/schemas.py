from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

AssetClass = Literal["equity", "index", "etf", "forex", "commodity", "crypto"]

class Instrument(BaseModel):
    symbol: str
    name: str
    asset_class: AssetClass | None = None
    exchange: str | None = None
    currency: str | None = None
    region: str | None = None
    provider_symbol: str | None = None

class MarketBar(BaseModel):
    timestamp: datetime
    open: float | None = None
    high: float | None = None
    low: float | None = None
    close: float
    volume: float | None = None

class Quote(BaseModel):
    instrument: Instrument
    price: float
    currency: str | None = None
    previous_close: float | None = None
    change: float | None = None
    change_percent: float | None = None
    timestamp: datetime
    provider: str
    data_status: Literal["delayed_or_unspecified", "end_of_day", "mock"] = "delayed_or_unspecified"

class HistoryResponse(BaseModel):
    instrument: Instrument
    interval: str
    bars: list[MarketBar]
    provider: str
    retrieved_at: datetime

class IndicatorResponse(BaseModel):
    instrument: Instrument
    as_of: datetime
    close: float
    sma_20: float | None = None
    sma_50: float | None = None
    sma_200: float | None = None
    volatility_20d: float | None = None
    annualized_volatility_20d: float | None = None
    rsi_14: float | None = None
    provider: str
    data_status: str
