from datetime import datetime, timezone, timedelta
from app.analytics.indicators import calculate_indicators
from app.schemas import MarketBar

def make_bars(values):
    start = datetime(2025, 1, 1, tzinfo=timezone.utc)
    return [MarketBar(timestamp=start + timedelta(days=i), close=value) for i, value in enumerate(values)]

def test_sma_and_volatility_are_computed_for_sufficient_history():
    values = [100 + i for i in range(220)]
    result = calculate_indicators(make_bars(values))
    assert result["close"] == 319
    assert result["sma_20"] == sum(values[-20:]) / 20
    assert result["sma_50"] == sum(values[-50:]) / 50
    assert result["sma_200"] == sum(values[-200:]) / 200
    assert result["volatility_20d"] is not None
    assert result["annualized_volatility_20d"] > result["volatility_20d"]

def test_short_history_returns_none_for_unavailable_indicators():
    result = calculate_indicators(make_bars([10, 11, 12]))
    assert result["sma_20"] is None
    assert result["sma_50"] is None
    assert result["sma_200"] is None
    assert result["volatility_20d"] is None

def test_rsi_is_bounded():
    result = calculate_indicators(make_bars([100 + i for i in range(20)]))
    assert 0 <= result["rsi_14"] <= 100
