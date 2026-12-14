"""Financial intelligence and cross-border Pydantic v2 schemas."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import ConfidenceLevel


class FinancialTransactionInput(BaseModel):
    transaction_id: str = Field(min_length=1, max_length=120)
    transaction_date: date
    transaction_type: Literal["incoming", "outgoing"]
    amount: float = Field(gt=0)
    currency: str = Field(min_length=3, max_length=10)
    country: str = Field(min_length=2, max_length=100)
    supplier: str | None = Field(default=None, max_length=200)
    buyer: str | None = Field(default=None, max_length=200)
    category: str = Field(default="general", max_length=100)
    payment_status: str = Field(default="completed", max_length=50)
    expected_date: date | None = None
    actual_settlement_date: date | None = None
    exchange_rate: float | None = Field(default=None, gt=0)


class CrossBorderMovementInput(BaseModel):
    transaction_id: str = Field(min_length=1, max_length=120)
    origin_country: str = Field(min_length=2, max_length=100)
    destination_country: str = Field(min_length=2, max_length=100)
    currency: str = Field(min_length=3, max_length=10)
    amount: float = Field(gt=0)
    exchange_rate: float | None = Field(default=None, gt=0)
    transaction_date: date
    status: str = Field(default="completed", max_length=50)
    category: str = Field(default="supplier_payment", max_length=100)


class InvalidRowDetail(BaseModel):
    row_number: int
    reason: str
    raw_preview: dict[str, Any] = Field(default_factory=dict)


class DatasetQualityReport(BaseModel):
    total_rows_read: int
    valid_rows_count: int
    invalid_rows_count: int
    duplicate_rows_in_file: int
    duplicate_rows_in_db: int
    missing_value_counts: dict[str, int] = Field(default_factory=dict)
    invalid_rows: list[InvalidRowDetail] = Field(default_factory=list)


class WeeklyFinancialSummary(BaseModel):
    week_start: date
    week_end: date
    week_label: str
    total_incoming: float
    total_outgoing: float
    net_cash_flow: float
    transaction_count: int
    delayed_count: int
    delayed_amount: float
    incoming_change_pct: float | None = None
    outgoing_change_pct: float | None = None
    net_cash_flow_change_pct: float | None = None


class UnusualTransactionPattern(BaseModel):
    transaction_id: str
    transaction_date: date
    amount: float
    currency: str
    supplier_or_counterparty: str | None = None
    reason: str
    z_score: float | None = None
    evidence: dict[str, Any] = Field(default_factory=dict)
    requires_review: bool = True


class SupplierPaymentTrend(BaseModel):
    supplier: str
    total_paid: float
    transaction_count: int
    delayed_count: int
    delay_rate_pct: float
    average_payment: float
    attention_needed: bool
    reason: str | None = None


class FinancialRiskIndicator(BaseModel):
    indicator: str
    severity: Literal["low", "medium", "high"]
    metric_value: str
    evidence: str


class FinancialMetricsBundle(BaseModel):
    total_incoming: float
    total_outgoing: float
    net_cash_flow: float
    transaction_count: int
    delayed_transactions_count: int
    delayed_transactions_total: float
    weekly_summaries: list[WeeklyFinancialSummary]
    unusual_patterns: list[UnusualTransactionPattern]
    supplier_trends: list[SupplierPaymentTrend]
    risk_indicators: list[FinancialRiskIndicator]
    currencies_present: list[str]
    missing_exchange_rates: bool = False


class FinancialUploadResponse(BaseModel):
    dataset_id: str
    dataset_type: Literal["financial_transactions", "cross_border_movements"]
    filename: str
    quality_report: DatasetQualityReport
    financial_metrics: FinancialMetricsBundle | None = None
    cross_border_summary: CrossBorderAnalysisResponse | None = None
    uploaded_at: datetime


class WeeklyFinancialResponse(BaseModel):
    company_id: str
    weeks: list[WeeklyFinancialSummary]
    overall_metrics: FinancialMetricsBundle
    pagination: dict[str, Any]


class CountryMovementSummary(BaseModel):
    country: str
    total_amount: float
    base_currency_equivalent: float | None = None
    transaction_count: int
    share_pct: float
    week_over_week_change_pct: float | None = None


class WeeklyCrossBorderSummary(BaseModel):
    week_label: str
    week_start: date
    total_amount: float
    transaction_count: int
    top_destination: str | None = None
    change_pct: float | None = None


class ExchangeRateDifference(BaseModel):
    currency: str
    observed_avg_rate: float
    verified_reference_rate: float
    difference_pct: float
    verified_source: str
    period_date: date


class CrossBorderAnalysisResponse(BaseModel):
    company_id: str
    total_movements: int
    total_volume: float
    base_currency_volume: float | None = None
    top_destination_countries: list[CountryMovementSummary]
    weekly_international_changes: list[WeeklyCrossBorderSummary]
    unusual_variations: list[UnusualTransactionPattern]
    exchange_rate_differences: list[ExchangeRateDifference]
    insights: list[str]
    missing_information: list[str] = Field(default_factory=list)


class FinancialAnalyzeRequest(BaseModel):
    question: str = Field(
        default="Provide a weekly financial intelligence review highlighting cash flow, supplier delays, cross-border shifts, and risks.",
        min_length=5,
        max_length=2000,
    )
    start_date: date | None = None
    end_date: date | None = None
    include_cross_border: bool = True
    save_report: bool = True


class FinancialAIInterpretation(BaseModel):
    executive_summary: str
    supporting_metrics: list[str]
    identified_patterns: list[str]
    potential_risks: list[str]
    recommended_actions: list[str]
    missing_information: list[str]
    confidence: ConfidenceLevel = ConfidenceLevel.medium


class FinancialAnalyzeResponse(BaseModel):
    company_id: str
    calculated_metrics: FinancialMetricsBundle
    cross_border_summary: CrossBorderAnalysisResponse | None = None
    ai_interpretation: FinancialAIInterpretation
    report_id: str | None = None
    analyzed_at: datetime


FinancialUploadResponse.model_rebuild()
