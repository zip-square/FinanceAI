from __future__ import annotations
import hmac
from datetime import datetime, timezone
from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from app.config.settings import API_KEY, APP_NAME, PROVIDER
from app.instruments.catalog import search_instruments
from app.service import get_history, get_quote, get_indicators, get_overview

app = FastAPI(title=APP_NAME, description="Global multi-asset market data and deterministic market indicators. Data availability and delay depend on the provider.", version="0.1.0")

def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Market API is not configured. Set MARKET_API_KEY.")
    if not x_api_key or not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing API key.")

@app.get("/health")
def health():
    return {"status": "ok", "service": APP_NAME, "provider": PROVIDER, "timestamp": datetime.now(timezone.utc)}

@app.get("/api/v1/markets/overview", dependencies=[Depends(require_api_key)])
def market_overview():
    return get_overview()

@app.get("/api/v1/markets/assets", dependencies=[Depends(require_api_key)])
def asset_coverage():
    return {"asset_classes": ["equity", "index", "etf", "forex", "commodity", "crypto"]}

@app.get("/api/v1/instruments/search", dependencies=[Depends(require_api_key)])
def instruments(query: str = "", asset_class: str | None = None):
    allowed = {"equity", "index", "etf", "forex", "commodity", "crypto"}
    if asset_class and asset_class not in allowed:
        raise HTTPException(status_code=422, detail="Unsupported asset_class.")
    return {"instruments": search_instruments(query, asset_class)}

@app.get("/api/v1/markets/quote/{symbol}", dependencies=[Depends(require_api_key)])
def quote(symbol: str):
    try:
        return get_quote(symbol)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Market data provider request failed: {type(exc).__name__}")

@app.get("/api/v1/markets/history/{symbol}", dependencies=[Depends(require_api_key)])
def history(symbol: str, period: str = Query("1y", pattern="^(1d|5d|1mo|3mo|6mo|1y|2y|5y|10y|max)$"),
            interval: str = Query("1d", pattern="^(1d|1wk|1mo)$")):
    try:
        return get_history(symbol, period, interval)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Market data provider request failed: {type(exc).__name__}")

@app.get("/api/v1/markets/indicators/{symbol}", dependencies=[Depends(require_api_key)])
def indicators(symbol: str):
    try:
        return get_indicators(symbol)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Market data provider request failed: {type(exc).__name__}")

@app.get("/api/v1/markets/sectors", dependencies=[Depends(require_api_key)])
def sectors():
    return {"status": "not_configured", "sectors": [], "message": "Sector coverage requires a configured provider with a licensed sector classification and constituents feed."}
