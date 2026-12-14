from __future__ import annotations
import math
from app.schemas import MarketBar

def calculate_indicators(bars: list[MarketBar]) -> dict:
    closes = [bar.close for bar in bars if math.isfinite(bar.close)]
    if not closes:
        raise ValueError("At least one valid close price is required.")
    result = {"close": closes[-1], "sma_20": _mean(closes[-20:]) if len(closes) >= 20 else None,
              "sma_50": _mean(closes[-50:]) if len(closes) >= 50 else None,
              "sma_200": _mean(closes[-200:]) if len(closes) >= 200 else None,
              "volatility_20d": None, "annualized_volatility_20d": None, "rsi_14": None}
    returns = [(closes[i] / closes[i-1]) - 1 for i in range(1, len(closes)) if closes[i-1] != 0]
    if len(returns) >= 20:
        sample = returns[-20:]
        mean = sum(sample) / len(sample)
        variance = sum((x - mean) ** 2 for x in sample) / (len(sample) - 1)
        vol = math.sqrt(variance)
        result["volatility_20d"] = vol
        result["annualized_volatility_20d"] = vol * math.sqrt(252)
    if len(closes) >= 15:
        changes = [closes[i] - closes[i-1] for i in range(1, len(closes))]
        recent = changes[-14:]
        gains = sum(max(x, 0) for x in recent) / 14
        losses = sum(max(-x, 0) for x in recent) / 14
        result["rsi_14"] = 100.0 if losses == 0 and gains > 0 else (50.0 if losses == 0 else 100 - (100 / (1 + gains / losses)))
    return result

def _mean(values: list[float]) -> float:
    return sum(values) / len(values)
