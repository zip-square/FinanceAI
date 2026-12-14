"""Pydantic v2 schemas for invested stock portfolio, Gemini live stock analysis, and voice agent."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ConfidenceLevel


class StockHoldingInput(BaseModel):
    ticker: str = Field(min_length=1, max_length=20)
    company_name: str | None = Field(default=None, max_length=120)
    shares: float = Field(gt=0)
    buy_price: float = Field(gt=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    notes: str | None = Field(default=None, max_length=500)


class LiveStockQuote(BaseModel):
    ticker: str
    requested_ticker: str | None = None
    company_name: str | None = None
    exchange: str | None = None
    current_price: float | None = None
    previous_close: float | None = None
    daily_change: float | None = None
    daily_change_pct: float | None = None
    day_high: float | None = None
    day_low: float | None = None
    fifty_two_week_high: float | None = None
    fifty_two_week_low: float | None = None
    volume: int | None = None
    currency: str = "USD"
    market_state: str | None = None
    quote_source: str = "unavailable"
    price_history: list[dict[str, Any]] = Field(default_factory=list)
    invested_value: float
    current_value: float | None = None
    unrealized_pnl: float | None = None
    unrealized_pnl_pct: float | None = None
    allocation_pct: float = 0.0
    shares: float
    buy_price: float


class LiveSingleQuoteResponse(BaseModel):
    ticker: str
    requested_symbol: str
    company_name: str | None = None
    exchange: str | None = None
    current_price: float | None = None
    previous_close: float | None = None
    daily_change: float | None = None
    daily_change_pct: float | None = None
    day_high: float | None = None
    day_low: float | None = None
    fifty_two_week_high: float | None = None
    fifty_two_week_low: float | None = None
    volume: int | None = None
    currency: str = "USD"
    market_state: str | None = None
    quote_source: str = "unavailable"
    price_history: list[dict[str, Any]] = Field(default_factory=list)


class StockAnalyzeRequest(BaseModel):
    holdings: list[StockHoldingInput] = Field(min_length=1, max_length=30)
    question: str = Field(
        default="Analyze my invested stocks, live price movements, portfolio concentration, risks, and actionable outlook.",
        min_length=3,
        max_length=2000,
    )
    language: str = Field(default="English", max_length=40)
    fetch_live_quotes: bool = True


class HoldingAIInsight(BaseModel):
    ticker: str
    stance: Literal["bullish", "neutral", "cautious", "review_needed"] = "neutral"
    summary: str
    key_drivers: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    suggested_action: str


class StockGeminiAnalysis(BaseModel):
    executive_summary: str
    detailed_analysis: str
    holding_insights: list[HoldingAIInsight] = Field(default_factory=list)
    portfolio_risks: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium


class StockAnalyzeResponse(BaseModel):
    portfolio_summary: dict[str, Any]
    quotes: list[LiveStockQuote]
    ai_analysis: StockGeminiAnalysis
    model_used: str
    token_usage: dict[str, int] = Field(default_factory=dict)
    disclaimer: str = (
        "AI-generated portfolio analysis for informational purposes only; not licensed investment advice."
    )
    analyzed_at: datetime


class VoiceChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class VoiceAgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    mode: Literal["general", "market_intelligence", "stock_analysis", "news_intelligence"] = "general"
    language: str = Field(default="English", max_length=40)
    conversation_history: list[VoiceChatTurn] = Field(default_factory=list, max_length=12)
    holdings: list[StockHoldingInput] = Field(default_factory=list, max_length=20)
    include_company_context: bool = True


class LiveNewsItem(BaseModel):
    id: str
    title: str
    summary: str
    category: str
    source: str
    url: str
    imageUrl: str | None = None
    publishedAt: str
    relatedCompany: str
    tickers: list[str] = Field(default_factory=list)


class LiveNewsResponse(BaseModel):
    items: list[LiveNewsItem]
    categories: list[str]
    source_status: str
    fetched_at: datetime


class NewsAnalyzeRequest(BaseModel):
    query: str = Field(
        default="Summarize the biggest technology stock market news catalysts and risks today.",
        min_length=3,
        max_length=1000,
    )
    category: str = "All"
    language: str = Field(default="English", max_length=40)


class NewsAnalyzeResponse(BaseModel):
    summary: str
    market_impact: list[str] = Field(default_factory=list)
    tickers_to_watch: list[str] = Field(default_factory=list)
    risks: list[str] = Field(default_factory=list)
    confidence: ConfidenceLevel = ConfidenceLevel.medium
    model_used: str
    token_usage: dict[str, int] = Field(default_factory=dict)
    articles_analyzed: int = 0
    analyzed_at: datetime


class VoiceAgentGeminiOutput(BaseModel):
    spoken_summary: str
    detailed_response: str
    key_points: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    suggested_follow_ups: list[str] = Field(default_factory=list)
    emotion_state: Literal["informative", "encouraging", "cautious"] = "informative"
    navigation_target: Literal[
        "none",
        "/stocks",
        "/news",
        "/tech-growth",
        "/dashboard",
        "/garment-connect",
        "/reports",
        "/users",
    ] = "none"
    confidence: ConfidenceLevel = ConfidenceLevel.medium


class VoiceAgentChatResponse(BaseModel):
    spoken_summary: str
    detailed_response: str
    key_points: list[str] = Field(default_factory=list)
    recommended_actions: list[str] = Field(default_factory=list)
    suggested_follow_ups: list[str] = Field(default_factory=list)
    emotion_state: Literal["informative", "encouraging", "cautious"] = "informative"
    navigation_target: str | None = None
    confidence: ConfidenceLevel = ConfidenceLevel.medium
    model_used: str
    token_usage: dict[str, int] = Field(default_factory=dict)
    gemini_active: bool = True
    responded_at: datetime
