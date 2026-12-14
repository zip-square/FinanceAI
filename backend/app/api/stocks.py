"""Live Stock Portfolio Analysis and Interactive Gemini Voice Agent API routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_stock_and_voice_service, require_permission
from app.schemas.common import APIResponse
from app.schemas.stocks import (
    LiveNewsResponse,
    LiveSingleQuoteResponse,
    NewsAnalyzeRequest,
    NewsAnalyzeResponse,
    StockAnalyzeRequest,
    StockAnalyzeResponse,
    StockHoldingInput,
    VoiceAgentChatRequest,
    VoiceAgentChatResponse,
)
from app.security.authorization import AuthorizedContext
from app.security.permissions import Permission
from app.services.stock_service import StockAndVoiceService, fetch_live_tech_stock_news

router = APIRouter(tags=["Stocks, Live News & Voice AI"])


@router.get("/stocks/quote", response_model=APIResponse[LiveSingleQuoteResponse])
def get_live_stock_quote(
    symbol: str = Query(..., min_length=1, max_length=40),
    _auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_READ)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[LiveSingleQuoteResponse]:
    """Resolve ticker or company name (e.g. TESLA -> TSLA) and return live market quote + 1M trend."""
    return APIResponse(data=service.get_single_live_quote(symbol))


@router.get("/stocks/portfolio", response_model=APIResponse[list[StockHoldingInput]])
def get_invested_portfolio(
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.FINANCIAL_READ)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[list[StockHoldingInput]]:
    """Retrieve the user's saved invested stock holdings."""
    items = service.get_portfolio(auth_ctx.company_id, auth_ctx.user.user_id)
    return APIResponse(data=[StockHoldingInput.model_validate(i) for i in items])


@router.put("/stocks/portfolio", response_model=APIResponse[list[StockHoldingInput]])
def save_invested_portfolio(
    holdings: list[StockHoldingInput],
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.AI_ANALYZE)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[list[StockHoldingInput]]:
    """Save the user's invested stock holdings."""
    saved = service.save_portfolio(auth_ctx.company_id, auth_ctx.user.user_id, holdings)
    return APIResponse(data=[StockHoldingInput.model_validate(i) for i in saved])


@router.post("/stocks/analyze", response_model=APIResponse[StockAnalyzeResponse])
def analyze_invested_stocks(
    payload: StockAnalyzeRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.AI_ANALYZE)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[StockAnalyzeResponse]:
    """Fetch live public quotes for invested stocks and run Gemini AI portfolio analysis."""
    result = service.analyze_portfolio(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )
    return APIResponse(data=result)


@router.post("/voice-agent/chat", response_model=APIResponse[VoiceAgentChatResponse])
def chat_with_voice_agent(
    payload: VoiceAgentChatRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.AI_ANALYZE)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[VoiceAgentChatResponse]:
    """Interactive Gemini Voice AI endpoint returning spoken summary + detailed structured output."""
    result = service.voice_chat(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )
    return APIResponse(data=result)


@router.get("/news/live", response_model=APIResponse[LiveNewsResponse])
def get_live_tech_stock_news(
    category: str = Query(default="All"),
    q: str = Query(default=""),
    limit: int = Query(default=18, ge=1, le=35),
    _auth_ctx: AuthorizedContext = Depends(require_permission(Permission.INTELLIGENCE_READ)),
) -> APIResponse[LiveNewsResponse]:
    """Fetch real-time technology and stock market news from live RSS feeds."""
    return APIResponse(data=fetch_live_tech_stock_news(category=category, query=q, limit=limit))


@router.post("/news/analyze", response_model=APIResponse[NewsAnalyzeResponse])
def analyze_live_tech_stock_news(
    payload: NewsAnalyzeRequest,
    auth_ctx: AuthorizedContext = Depends(require_permission(Permission.AI_ANALYZE)),
    service: StockAndVoiceService = Depends(get_stock_and_voice_service),
) -> APIResponse[NewsAnalyzeResponse]:
    """Summarize and interpret live technology & stock-market news using Google Gemini."""
    result = service.analyze_live_news(
        company_id=auth_ctx.company_id,
        user_id=auth_ctx.user.user_id,
        request=payload,
    )
    return APIResponse(data=result)
