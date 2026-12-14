# Market Intelligence Agent

## Purpose and boundary

Market Intelligence is an independent FinanceAI agent in `agents/market-intelligence/`. It retrieves market price history through a provider adapter, normalises it into a stable API schema, and calculates deterministic indicators. It is a data/analytics service, not an investment adviser, trading system, or broker.

It runs separately from NewsAI. It does not import NewsAI code, share its database, or require Gemini. The FinanceAI backend can consume both agents over HTTP and combine their results.

## Initial coverage

The initial instrument discovery catalogue spans:
- Equities (unknown symbols are accepted as provider symbols; the catalogue is not a complete security master)
- Indices
- ETFs
- Foreign exchange
- Commodities
- Crypto-assets

The starter catalogue includes representative instruments from the US, UK, Japan, India, and global markets. It is deliberately small and must not be mistaken for comprehensive global exchange coverage.

## Architecture

```text
Backend / authorised client
          |
          | X-API-Key
          v
     FastAPI API
          |
     Service layer
          |
   Provider interface
          |
    Yahoo Finance adapter
          |
     Market history
          |
 Deterministic indicators
```

Provider-specific logic is isolated in `app/providers/`. Replace or supplement the development adapter with a licensed provider before production use. Instrument metadata is maintained in `app/instruments/catalog.py`.

## Data provider and limitations

The initial adapter uses the `yfinance` Python package for development and prototyping. Yahoo Finance availability, symbol coverage, timestamps, corporate-action treatment, rate limits, and delays are not guaranteed. Data may be delayed, end-of-day, incomplete, or unavailable. The API labels provider data as `delayed_or_unspecified`; it does not claim real-time quotes.

Yahoo Finance is not a substitute for a licensed market-data agreement. Review the provider's terms and obtain appropriate exchange/vendor licences before commercial, production, redistribution, or execution use. Never infer a live quote from a stale close.

No synthetic values are generated when a provider fails. A provider failure returns an HTTP error; a missing instrument/data result returns 404. Timestamps are timezone-aware where the upstream source supplies them; naive timestamps are interpreted as UTC by the adapter. Provider-native currency is preserved where known; unknown currency remains null.

## Project structure

```text
market-intelligence/
├── app/
│   ├── analytics/indicators.py
│   ├── config/settings.py
│   ├── instruments/catalog.py
│   ├── providers/base.py
│   ├── providers/yfinance_provider.py
│   ├── api.py
│   ├── schemas.py
│   └── service.py
├── tests/
├── main.py
├── requirements.txt
├── .env.example
└── README.md
```

## Setup (Windows PowerShell)

Run from the FinanceAI repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r agents/market-intelligence/requirements.txt
Copy-Item agents/market-intelligence/.env.example agents/market-intelligence/.env
```

Edit `agents/market-intelligence/.env` and set a long random secret:

```env
MARKET_API_KEY=replace-with-a-long-random-secret
MARKET_DATA_PROVIDER=yfinance
MARKET_REQUEST_TIMEOUT_SECONDS=20
MARKET_MAX_HISTORY_DAYS=3650
```

The current implementation requires `MARKET_API_KEY` for all `/api/v1/*` routes. `/health` is public. Never commit `.env`, put the key in frontend/browser code, or reuse a publicly exposed key. The real environment file is ignored by Git.

## Run the service

From the repository root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.api:app --app-dir agents/market-intelligence --host 127.0.0.1 --port 8001
```

Or from `agents/market-intelligence` with the virtual environment active:

```powershell
python main.py
```

- Base URL: `http://127.0.0.1:8001`
- OpenAPI docs: `http://127.0.0.1:8001/docs`
- OpenAPI JSON: `http://127.0.0.1:8001/openapi.json`

Keep the process running while the backend calls it. For remote access, use a private network/VPN or deploy behind HTTPS and a production ASGI server/reverse proxy. Do not expose the development server directly to the public internet.

## API contract

All `/api/v1/*` endpoints require:

```http
X-API-Key: <MARKET_API_KEY>
```

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Public health check |
| GET | `/api/v1/markets/overview` | Provider and coverage summary |
| GET | `/api/v1/markets/assets` | Supported asset classes |
| GET | `/api/v1/instruments/search?query=gold&asset_class=commodity` | Search starter catalogue |
| GET | `/api/v1/markets/quote/{symbol}` | Latest available bar and previous-bar change |
| GET | `/api/v1/markets/history/{symbol}?period=1y&interval=1d` | Historical OHLCV bars |
| GET | `/api/v1/markets/indicators/{symbol}` | SMA, realised volatility and RSI |
| GET | `/api/v1/markets/sectors` | Explicit not-configured response until a sector data source is integrated |

History period values: `1d`, `5d`, `1mo`, `3mo`, `6mo`, `1y`, `2y`, `5y`, `10y`, `max`. Supported intervals: `1d`, `1wk`, `1mo`.

Example PowerShell request:

```powershell
$headers = @{ "X-API-Key" = $env:MARKET_API_KEY }
Invoke-RestMethod -Uri "http://127.0.0.1:8001/api/v1/markets/quote/SPY" -Headers $headers
Invoke-RestMethod -Uri "http://127.0.0.1:8001/api/v1/markets/history/BTC-USD?period=1y&interval=1d" -Headers $headers
```

Symbols are provider-specific. Examples include `SPY`, `^GSPC`, `^NSEI`, `EURUSD=X`, `GC=F`, and `BTC-USD`. Unknown symbols are passed through to the provider as symbols; the service does not verify that they are equities or infer their asset class.

### Response and error handling

Responses include instrument metadata, provider name, retrieval timestamp and provider-data status. Historical bars include timestamp, OHLC and volume (volume may be null). Quote change is calculated against the previous returned bar, not necessarily the previous exchange session.

- `401`: missing or invalid API key.
- `503`: service API key is not configured.
- `404`: provider returned no usable data for the symbol.
- `502`: upstream provider request failed; the response intentionally avoids returning raw upstream exception content.

The overview is a provider/coverage summary, not a real-time global market snapshot. Sector performance is not implemented until a source with sector classification and constituent coverage is selected.

## Indicators

Indicators are calculated from returned close prices in chronological order:
- SMA 20, 50 and 200: arithmetic moving averages; null until sufficient observations exist.
- 20-observation realised volatility: sample standard deviation of simple close-to-close returns.
- Annualised volatility: 20-observation volatility multiplied by square root of 252 (a conventional equity-market annualisation; interpret cautiously for 24/7 assets).
- RSI 14: simple average gains/losses over the latest 14 changes; it is a transparent starter implementation, not Wilder-smoothed RSI.

These are descriptive calculations, not forecasts or recommendations. Validate methodology and calendars for each asset class before using indicators in investment workflows.

## Tests

From the agent directory:

```powershell
..\..\.venv\Scripts\python.exe -m pytest -q
```

The API tests use a deterministic fake provider; they do not depend on live market connectivity. Indicator tests validate calculations and insufficient-history behavior.

## Backend integration

Keep the market API URL and key on the backend server:

```env
MARKET_INTELLIGENCE_BASE_URL=http://127.0.0.1:8001
MARKET_INTELLIGENCE_API_KEY=<same value as MARKET_API_KEY>
```

The backend should call the agent with `X-API-Key`, apply a finite timeout, handle 401/404/502 responses, and cache results according to provider freshness and market calendars. Do not call this service directly from browser code. When services run on different computers, `127.0.0.1` refers to the caller itself; configure a reachable private/deployed URL.

Example Python backend client:

```python
import os
import httpx

async def get_market_quote(symbol: str) -> dict:
    base = os.environ["MARKET_INTELLIGENCE_BASE_URL"].rstrip("/")
    key = os.environ["MARKET_INTELLIGENCE_API_KEY"]
    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.get(
            f"{base}/api/v1/markets/quote/{symbol}",
            headers={"X-API-Key": key},
        )
        response.raise_for_status()
        return response.json()
```

## AI coding assistant instructions

1. Read this README and inspect the actual implementation before changing it.
2. Keep Market Intelligence independent from NewsAI; do not import NewsAI modules or share its database.
3. Preserve provider abstraction and stable Pydantic response schemas.
4. Do not invent prices, timestamps, exchanges, currencies, classifications, or coverage.
5. Distinguish real-time, delayed, end-of-day, and unknown freshness. Never label yfinance results real-time.
6. Keep API credentials server-side and never commit `.env`.
7. Add deterministic tests using fake providers; do not make unit tests depend on live market data.
8. Do not implement trading, portfolio allocation, forecasts, or broker execution in this agent.
9. A provider error must remain visible; do not silently substitute mock or stale data.
10. Document provider licensing, exchange coverage, and methodology limitations.

## Current scope and next extensions

Implemented: provider interface, Yahoo Finance development adapter, starter global multi-asset catalogue, quote/history endpoints, deterministic indicators, API-key authentication, and automated tests.

Not yet implemented: licensed real-time feeds, comprehensive global instrument master, exchange calendars, sector/industry constituents, corporate actions, fundamentals, news-event correlation, persistent historical warehouse, streaming updates, and portfolio/risk/execution features. These require separate design and data-source decisions.
