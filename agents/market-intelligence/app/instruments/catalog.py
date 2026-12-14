from __future__ import annotations
from app.schemas import Instrument

# Small discovery catalogue, not a complete global security master.
CATALOG = [
    Instrument(symbol="SPY", name="SPDR S&P 500 ETF", asset_class="etf", exchange="NYSE Arca", currency="USD", region="US"),
    Instrument(symbol="QQQ", name="Invesco QQQ Trust", asset_class="etf", exchange="NASDAQ", currency="USD", region="US"),
    Instrument(symbol="^GSPC", name="S&P 500", asset_class="index", exchange="S&P", currency="USD", region="US"),
    Instrument(symbol="^DJI", name="Dow Jones Industrial Average", asset_class="index", exchange="DJI", currency="USD", region="US"),
    Instrument(symbol="^FTSE", name="FTSE 100", asset_class="index", exchange="LSE", currency="GBP", region="UK"),
    Instrument(symbol="^N225", name="Nikkei 225", asset_class="index", exchange="TSE", currency="JPY", region="Japan"),
    Instrument(symbol="^NSEI", name="NIFTY 50", asset_class="index", exchange="NSE", currency="INR", region="India"),
    Instrument(symbol="EURUSD=X", name="EUR/USD", asset_class="forex", currency="USD", region="Global"),
    Instrument(symbol="JPY=X", name="USD/JPY", asset_class="forex", currency="JPY", region="Global"),
    Instrument(symbol="GC=F", name="Gold Futures", asset_class="commodity", currency="USD", region="Global"),
    Instrument(symbol="CL=F", name="WTI Crude Oil Futures", asset_class="commodity", currency="USD", region="Global"),
    Instrument(symbol="BTC-USD", name="Bitcoin", asset_class="crypto", currency="USD", region="Global"),
    Instrument(symbol="ETH-USD", name="Ether", asset_class="crypto", currency="USD", region="Global"),
]

def find_instrument(symbol: str) -> Instrument:
    key = symbol.strip().upper()
    for item in CATALOG:
        if item.symbol.upper() == key:
            return item
    # Unknown symbols are accepted as provider symbols, but never guessed into a name or asset class.
    return Instrument(symbol=key, name=key, asset_class="equity", provider_symbol=key)

def search_instruments(query: str = "", asset_class: str | None = None) -> list[Instrument]:
    q = query.casefold().strip()
    return [item for item in CATALOG if (not q or q in item.symbol.casefold() or q in item.name.casefold())
            and (not asset_class or item.asset_class == asset_class)]
