import os
os.environ["MARKET_API_KEY"] = "test-market-key"

from datetime import datetime, timezone
from fastapi.testclient import TestClient
from app.api import app
from app.service import set_provider
from app.schemas import MarketBar

class FakeProvider:
    name = "mock"
    def history(self, instrument, period, interval):
        return [
            MarketBar(timestamp=datetime(2025, 1, 1, tzinfo=timezone.utc), close=100),
            MarketBar(timestamp=datetime(2025, 1, 2, tzinfo=timezone.utc), close=105),
        ]

client = TestClient(app)

def setup_function():
    set_provider(FakeProvider())

def teardown_function():
    from app.service import YFinanceProvider
    set_provider(YFinanceProvider())

def headers():
    return {"X-API-Key": "test-market-key"}

def test_health_is_public():
    assert client.get("/health").status_code == 200

def test_market_endpoint_requires_api_key():
    assert client.get("/api/v1/markets/overview").status_code == 401

def test_instrument_search_requires_api_key():
    assert client.get("/api/v1/instruments/search").status_code == 401

def test_market_overview_with_api_key():
    response = client.get("/api/v1/markets/overview", headers=headers())
    assert response.status_code == 200
    assert "crypto" in response.json()["coverage"]["asset_classes"]

def test_quote_uses_provider_data():
    response = client.get("/api/v1/markets/quote/SPY", headers=headers())
    assert response.status_code == 200
    assert response.json()["price"] == 105
    assert response.json()["change"] == 5
    assert response.json()["provider"] == "mock"

def test_instrument_search_filters_asset_class():
    response = client.get("/api/v1/instruments/search?asset_class=crypto", headers=headers())
    assert response.status_code == 200
    assert all(x["asset_class"] == "crypto" for x in response.json()["instruments"])

def test_history_returns_provider_bars():
    response = client.get("/api/v1/markets/history/SPY", headers=headers())
    assert response.status_code == 200
    assert len(response.json()["bars"]) == 2

def test_indicators_endpoint_returns_values():
    response = client.get("/api/v1/markets/indicators/SPY", headers=headers())
    assert response.status_code == 200
    assert response.json()["close"] == 105
