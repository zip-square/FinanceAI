from __future__ import annotations
from datetime import datetime
from typing import Protocol
from app.schemas import Instrument, MarketBar

class MarketDataProvider(Protocol):
    name: str
    def history(self, instrument: Instrument, period: str, interval: str) -> list[MarketBar]: ...
