"""Deterministic Python, Pandas, and NumPy calculations for financial and operations intelligence."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd

from app.schemas.financial import (
    CountryMovementSummary,
    CrossBorderAnalysisResponse,
    ExchangeRateDifference,
    FinancialMetricsBundle,
    FinancialRiskIndicator,
    SupplierPaymentTrend,
    UnusualTransactionPattern,
    WeeklyCrossBorderSummary,
    WeeklyFinancialSummary,
)
from app.schemas.operations import (
    HygieneComplianceSummary,
    TimeBoxSummary,
    TurnaroundRecordAnalysis,
    TurnaroundSummaryResponse,
    WorkerSatisfactionSummary,
)

DELAYED_STATUSES = {"delayed", "overdue", "late", "pending_overdue"}


def _round2(val: float) -> float:
    return round(float(val), 2)


def _pct_change(current: float, previous: float | None) -> float | None:
    if previous is None or previous == 0:
        return None
    return _round2(((current - previous) / abs(previous)) * 100.0)


def _parse_date(value: Any) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, date) and not isinstance(value, datetime):
        return value
    if isinstance(value, datetime):
        return value.date()
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _parse_datetime(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _is_delayed_tx(row: dict[str, Any]) -> bool:
    status = str(row.get("payment_status") or "").strip().lower()
    if status in DELAYED_STATUSES:
        return True
    expected = _parse_date(row.get("expected_date"))
    actual = _parse_date(row.get("actual_settlement_date"))
    if expected and actual and actual > expected:
        return True
    return False


def calculate_financial_metrics(transactions: list[dict[str, Any]]) -> FinancialMetricsBundle:
    """Compute verified financial totals, weekly trends, anomalies, supplier trends, and risk indicators."""
    if not transactions:
        return FinancialMetricsBundle(
            total_incoming=0.0,
            total_outgoing=0.0,
            net_cash_flow=0.0,
            transaction_count=0,
            delayed_transactions_count=0,
            delayed_transactions_total=0.0,
            weekly_summaries=[],
            unusual_patterns=[],
            supplier_trends=[],
            risk_indicators=[],
            currencies_present=[],
            missing_exchange_rates=False,
        )

    df = pd.DataFrame(transactions)
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce").fillna(0.0)
    df["tx_date"] = pd.to_datetime(df["transaction_date"], errors="coerce")
    df = df.dropna(subset=["tx_date"]).copy()
    df["transaction_type"] = df["transaction_type"].astype(str).str.lower().str.strip()
    df["currency"] = df["currency"].astype(str).str.upper().str.strip()
    df["is_delayed"] = [_is_delayed_tx(r) for r in df.to_dict(orient="records")]

    # Convert to base amount when exchange_rate is provided, else keep nominal amount
    if "exchange_rate" in df.columns:
        rates = pd.to_numeric(df["exchange_rate"], errors="coerce")
        missing_rates = bool((df["currency"] != "USD").any() and rates.isna().any())
        df["effective_amount"] = np.where(rates.notna() & (rates > 0), df["amount"] * rates, df["amount"])
    else:
        missing_rates = bool((df["currency"] != "USD").any())
        df["effective_amount"] = df["amount"]

    incoming_mask = df["transaction_type"] == "incoming"
    outgoing_mask = df["transaction_type"] == "outgoing"

    total_incoming = _round2(df.loc[incoming_mask, "effective_amount"].sum())
    total_outgoing = _round2(df.loc[outgoing_mask, "effective_amount"].sum())
    net_cash_flow = _round2(total_incoming - total_outgoing)

    delayed_df = df[df["is_delayed"]]
    delayed_count = int(len(delayed_df))
    delayed_total = _round2(delayed_df["effective_amount"].sum())

    # Weekly grouping (Monday-Sunday ISO weeks)
    df["week_start"] = df["tx_date"].dt.to_period("W-SUN").apply(lambda p: p.start_time.date())
    weekly_summaries: list[WeeklyFinancialSummary] = []
    prev_in: float | None = None
    prev_out: float | None = None
    prev_net: float | None = None

    for week_start, group in df.groupby("week_start", sort=True):
        w_in = _round2(group.loc[group["transaction_type"] == "incoming", "effective_amount"].sum())
        w_out = _round2(group.loc[group["transaction_type"] == "outgoing", "effective_amount"].sum())
        w_net = _round2(w_in - w_out)
        w_delayed = group[group["is_delayed"]]
        iso_year, iso_week, _ = week_start.isocalendar()
        weekly_summaries.append(
            WeeklyFinancialSummary(
                week_start=week_start,
                week_end=week_start + timedelta(days=6),
                week_label=f"{iso_year}-W{iso_week:02d}",
                total_incoming=w_in,
                total_outgoing=w_out,
                net_cash_flow=w_net,
                transaction_count=int(len(group)),
                delayed_count=int(len(w_delayed)),
                delayed_amount=_round2(w_delayed["effective_amount"].sum()),
                incoming_change_pct=_pct_change(w_in, prev_in),
                outgoing_change_pct=_pct_change(w_out, prev_out),
                net_cash_flow_change_pct=_pct_change(w_net, prev_net),
            )
        )
        prev_in, prev_out, prev_net = w_in, w_out, w_net

    # Unusual transaction patterns via Z-score and IQR (never labelled as fraud)
    unusual_patterns: list[UnusualTransactionPattern] = []
    if len(df) >= 4:
        mean_amt = float(df["effective_amount"].mean())
        std_amt = float(df["effective_amount"].std(ddof=0))
        q1 = float(df["effective_amount"].quantile(0.25))
        q3 = float(df["effective_amount"].quantile(0.75))
        iqr = q3 - q1
        upper_iqr = q3 + 1.5 * iqr if iqr > 0 else float("inf")

        for row in df.to_dict(orient="records"):
            eff = float(row["effective_amount"])
            z_score = ((eff - mean_amt) / std_amt) if std_amt > 0 else 0.0
            is_high_z = abs(z_score) >= 2.0
            is_iqr_outlier = eff > upper_iqr
            if is_high_z or is_iqr_outlier:
                counterparty = row.get("supplier") or row.get("buyer")
                unusual_patterns.append(
                    UnusualTransactionPattern(
                        transaction_id=str(row.get("external_transaction_id") or row.get("transaction_id")),
                        transaction_date=row["tx_date"].date(),
                        amount=_round2(float(row["amount"])),
                        currency=str(row["currency"]),
                        supplier_or_counterparty=str(counterparty) if counterparty else None,
                        reason=(
                            f"Transaction amount deviates significantly from baseline "
                            f"(mean={_round2(mean_amt)}, z-score={_round2(z_score)}). Requires verification, not fraud proof."
                        ),
                        z_score=_round2(z_score),
                        evidence={
                            "mean_amount": _round2(mean_amt),
                            "std_dev": _round2(std_amt),
                            "iqr_upper_bound": _round2(upper_iqr) if upper_iqr != float("inf") else None,
                            "effective_amount": _round2(eff),
                        },
                        requires_review=True,
                    )
                )

    # Supplier payment trends (outgoing transactions with supplier)
    supplier_trends: list[SupplierPaymentTrend] = []
    if "supplier" in df.columns:
        sup_df = df[outgoing_mask & df["supplier"].notna() & (df["supplier"].astype(str).str.strip() != "")]
        for supplier, group in sup_df.groupby("supplier"):
            tx_cnt = int(len(group))
            d_cnt = int(group["is_delayed"].sum())
            delay_rate = _round2((d_cnt / tx_cnt) * 100.0) if tx_cnt else 0.0
            total_paid = _round2(group["effective_amount"].sum())
            avg_pay = _round2(group["effective_amount"].mean())
            attention = delay_rate >= 25.0 or d_cnt >= 2
            reason = (
                f"{d_cnt} of {tx_cnt} payments delayed ({delay_rate}%)." if attention else None
            )
            supplier_trends.append(
                SupplierPaymentTrend(
                    supplier=str(supplier),
                    total_paid=total_paid,
                    transaction_count=tx_cnt,
                    delayed_count=d_cnt,
                    delay_rate_pct=delay_rate,
                    average_payment=avg_pay,
                    attention_needed=attention,
                    reason=reason,
                )
            )
        supplier_trends.sort(key=lambda s: (-s.delay_rate_pct, -s.total_paid))

    # Financial risk indicators
    risk_indicators: list[FinancialRiskIndicator] = []
    tx_count = int(len(df))
    delay_ratio = (delayed_count / tx_count) * 100.0 if tx_count else 0.0
    if net_cash_flow < 0:
        risk_indicators.append(
            FinancialRiskIndicator(
                indicator="Negative Net Cash Flow",
                severity="high",
                metric_value=f"{net_cash_flow}",
                evidence=f"Total outgoing ({total_outgoing}) exceeded total incoming ({total_incoming}).",
            )
        )
    if delay_ratio >= 20.0:
        risk_indicators.append(
            FinancialRiskIndicator(
                indicator="Elevated Delayed Payment Rate",
                severity="high" if delay_ratio >= 35.0 else "medium",
                metric_value=f"{_round2(delay_ratio)}%",
                evidence=f"{delayed_count} of {tx_count} transactions are delayed (total {delayed_total}).",
            )
        )
    elif delayed_count > 0:
        risk_indicators.append(
            FinancialRiskIndicator(
                indicator="Delayed Transactions Present",
                severity="low",
                metric_value=f"{delayed_count}",
                evidence=f"{delayed_count} transactions totaling {delayed_total} flagged as delayed.",
            )
        )
    if unusual_patterns:
        risk_indicators.append(
            FinancialRiskIndicator(
                indicator="Statistical Amount Outliers",
                severity="medium",
                metric_value=f"{len(unusual_patterns)}",
                evidence=f"{len(unusual_patterns)} transaction(s) exceeded statistical Z-score/IQR thresholds.",
            )
        )

    currencies = sorted(df["currency"].unique().tolist())
    return FinancialMetricsBundle(
        total_incoming=total_incoming,
        total_outgoing=total_outgoing,
        net_cash_flow=net_cash_flow,
        transaction_count=tx_count,
        delayed_transactions_count=delayed_count,
        delayed_transactions_total=delayed_total,
        weekly_summaries=weekly_summaries,
        unusual_patterns=unusual_patterns,
        supplier_trends=supplier_trends,
        risk_indicators=risk_indicators,
        currencies_present=currencies,
        missing_exchange_rates=missing_rates,
    )


def calculate_cross_border_analysis(
    *,
    company_id: str,
    movements: list[dict[str, Any]],
    verified_indicators: list[dict[str, Any]] | None = None,
) -> CrossBorderAnalysisResponse:
    """Compute cross-border fund movement totals, country rankings, WoW shifts, and FX comparisons."""
    if not movements:
        return CrossBorderAnalysisResponse(
            company_id=company_id,
            total_movements=0,
            total_volume=0.0,
            base_currency_volume=0.0,
            top_destination_countries=[],
            weekly_international_changes=[],
            unusual_variations=[],
            exchange_rate_differences=[],
            insights=[],
            missing_information=["No cross-border movement records found for this company."],
        )

    df = pd.DataFrame(movements)
    df["amount"] = pd.to_numeric(df["amount"], errors="coerce").fillna(0.0)
    df["tx_date"] = pd.to_datetime(df["transaction_date"], errors="coerce")
    df = df.dropna(subset=["tx_date"]).copy()
    df["currency"] = df["currency"].astype(str).str.upper().str.strip()
    df["destination_country"] = df["destination_country"].astype(str).str.strip()
    df["origin_country"] = df["origin_country"].astype(str).str.strip()

    rates = pd.to_numeric(df.get("exchange_rate"), errors="coerce") if "exchange_rate" in df.columns else pd.Series([np.nan] * len(df))
    has_all_rates = bool(rates.notna().all() and (rates > 0).all())
    df["base_amount"] = np.where(rates.notna() & (rates > 0), df["amount"] * rates, df["amount"])

    total_volume = _round2(df["amount"].sum())
    base_volume = _round2(df["base_amount"].sum()) if has_all_rates else None
    total_count = int(len(df))

    df["week_start"] = df["tx_date"].dt.to_period("W-SUN").apply(lambda p: p.start_time.date())
    weeks_sorted = sorted(df["week_start"].unique().tolist())

    # Destination country ranking + WoW change between latest two weeks
    top_countries: list[CountryMovementSummary] = []
    denom = float(df["base_amount"].sum()) or 1.0
    for country, group in df.groupby("destination_country"):
        c_vol = _round2(group["amount"].sum())
        c_base = _round2(group["base_amount"].sum())
        wow_pct: float | None = None
        if len(weeks_sorted) >= 2:
            prev_w = float(group.loc[group["week_start"] == weeks_sorted[-2], "base_amount"].sum())
            curr_w = float(group.loc[group["week_start"] == weeks_sorted[-1], "base_amount"].sum())
            wow_pct = _pct_change(curr_w, prev_w)
        top_countries.append(
            CountryMovementSummary(
                country=str(country),
                total_amount=c_vol,
                base_currency_equivalent=c_base if has_all_rates else None,
                transaction_count=int(len(group)),
                share_pct=_round2((c_base / denom) * 100.0),
                week_over_week_change_pct=wow_pct,
            )
        )
    top_countries.sort(key=lambda x: -(x.base_currency_equivalent or x.total_amount))

    # Weekly international changes
    weekly_cb: list[WeeklyCrossBorderSummary] = []
    prev_week_vol: float | None = None
    for w_start, group in df.groupby("week_start", sort=True):
        w_vol = _round2(group["base_amount"].sum())
        top_dest = (
            group.groupby("destination_country")["base_amount"].sum().idxmax()
            if len(group) > 0
            else None
        )
        iso_year, iso_week, _ = w_start.isocalendar()
        weekly_cb.append(
            WeeklyCrossBorderSummary(
                week_label=f"{iso_year}-W{iso_week:02d}",
                week_start=w_start,
                total_amount=w_vol,
                transaction_count=int(len(group)),
                top_destination=str(top_dest) if top_dest else None,
                change_pct=_pct_change(w_vol, prev_week_vol),
            )
        )
        prev_week_vol = w_vol

    # Unusual cross-border variations
    unusual: list[UnusualTransactionPattern] = []
    if len(df) >= 4:
        mean_v = float(df["base_amount"].mean())
        std_v = float(df["base_amount"].std(ddof=0))
        if std_v > 0:
            for row in df.to_dict(orient="records"):
                z = (float(row["base_amount"]) - mean_v) / std_v
                if abs(z) >= 2.0:
                    unusual.append(
                        UnusualTransactionPattern(
                            transaction_id=str(row.get("external_transaction_id") or row.get("transaction_id")),
                            transaction_date=row["tx_date"].date(),
                            amount=_round2(float(row["amount"])),
                            currency=str(row["currency"]),
                            supplier_or_counterparty=str(row["destination_country"]),
                            reason=f"Cross-border transfer deviates from baseline (z-score={_round2(z)}).",
                            z_score=_round2(z),
                            evidence={"mean_base_amount": _round2(mean_v), "std_dev": _round2(std_v)},
                            requires_review=True,
                        )
                    )

    # Verified exchange-rate differences
    fx_diffs: list[ExchangeRateDifference] = []
    missing_info: list[str] = []
    if not has_all_rates:
        missing_info.append("Some cross-border records are missing exchange_rate values.")

    if verified_indicators:
        fx_indicators = [
            ind
            for ind in verified_indicators
            if "exchange" in str(ind.get("category", "")).lower()
            or "fx" in str(ind.get("category", "")).lower()
            or "currency" in str(ind.get("indicator_name", "")).lower()
        ]
        for currency, grp in df.groupby("currency"):
            curr_upper = str(currency).upper()
            valid_rates = pd.to_numeric(grp.get("exchange_rate"), errors="coerce").dropna()
            if valid_rates.empty:
                continue
            obs_avg = float(valid_rates.mean())
            matching = []
            for ind in fx_indicators:
                ind_name = str(ind.get("indicator_name", "")).upper().strip()
                ind_unit = str(ind.get("unit", "")).upper().strip()
                if (
                    ind_name.startswith(f"{curr_upper}/")
                    or ind_unit.startswith(f"{curr_upper}/")
                    or ind_name == curr_upper
                    or ind_unit == curr_upper
                ):
                    matching.append(ind)
            if matching:
                ref = matching[0]
                ref_val = float(ref["value"])
                if ref_val > 0:
                    diff_pct = _round2(((obs_avg - ref_val) / ref_val) * 100.0)
                    fx_diffs.append(
                        ExchangeRateDifference(
                            currency=str(currency),
                            observed_avg_rate=round(obs_avg, 6),
                            verified_reference_rate=round(ref_val, 6),
                            difference_pct=diff_pct,
                            verified_source=str(ref.get("source_name", "verified_indicator")),
                            period_date=_parse_date(ref.get("period_date")) or date.today(),
                        )
                    )
    else:
        missing_info.append(
            "No verified reference exchange-rate indicators available for FX variance comparison."
        )

    insights: list[str] = []
    if top_countries:
        leader = top_countries[0]
        insights.append(
            f"Top destination country: {leader.country} ({leader.share_pct}% of volume across {leader.transaction_count} transfers)."
        )
    increased = [c for c in top_countries if c.week_over_week_change_pct is not None and c.week_over_week_change_pct > 0]
    if increased:
        top_growth = max(increased, key=lambda c: c.week_over_week_change_pct or 0.0)
        insights.append(
            f"Highest week-over-week destination increase: {top_growth.country} (+{top_growth.week_over_week_change_pct}%)."
        )
    if len(weekly_cb) >= 2 and weekly_cb[-1].change_pct is not None:
        insights.append(
            f"Latest week ({weekly_cb[-1].week_label}) international volume changed by {weekly_cb[-1].change_pct}% vs prior week."
        )
    if unusual:
        insights.append(f"{len(unusual)} unusual cross-border transaction variation(s) flagged for review.")

    return CrossBorderAnalysisResponse(
        company_id=company_id,
        total_movements=total_count,
        total_volume=total_volume,
        base_currency_volume=base_volume,
        top_destination_countries=top_countries,
        weekly_international_changes=weekly_cb,
        unusual_variations=unusual,
        exchange_rate_differences=fx_diffs,
        insights=insights,
        missing_information=missing_info,
    )


def calculate_turnaround_summary(company_id: str, records: list[dict[str, Any]]) -> TurnaroundSummaryResponse:
    """Compute actual turnaround hours, 24-hour SLA compliance, and department bottlenecks."""
    analyses: list[TurnaroundRecordAnalysis] = []
    dept_stats: dict[str, dict[str, Any]] = {}

    for rec in records:
        created = _parse_datetime(rec.get("order_created_at"))
        started = _parse_datetime(rec.get("processing_started_at")) or created
        expected = _parse_datetime(rec.get("expected_completion_at"))
        actual = _parse_datetime(rec.get("actual_completion_at"))
        sla_hours = float(rec.get("sla_hours") or 24.0)
        dept = str(rec.get("department") or "general")
        status = str(rec.get("status") or "in_progress")

        expected_hours = (
            _round2((expected - created).total_seconds() / 3600.0)
            if (created and expected)
            else sla_hours
        )
        turnaround_hours: float | None = None
        delay_hours: float | None = None
        exceeded_deadline = False
        exceeded_24h = False

        if started and actual:
            turnaround_hours = _round2(max(0.0, (actual - started).total_seconds() / 3600.0))
            if expected and actual > expected:
                delay_hours = _round2((actual - expected).total_seconds() / 3600.0)
                exceeded_deadline = True
            else:
                delay_hours = 0.0
            exceeded_24h = turnaround_hours > sla_hours
        elif expected and status.lower() in {"delayed", "overdue"}:
            exceeded_deadline = True

        item = TurnaroundRecordAnalysis(
            order_id=str(rec.get("order_id")),
            department=dept,
            turnaround_hours=turnaround_hours,
            expected_hours=expected_hours,
            delay_hours=delay_hours,
            exceeded_deadline=exceeded_deadline,
            exceeded_24h_sla=exceeded_24h,
            status=status,
        )
        analyses.append(item)

        bucket = dept_stats.setdefault(
            dept,
            {"total_orders": 0, "completed_orders": 0, "delayed_orders": 0, "turnaround_hours": []},
        )
        bucket["total_orders"] += 1
        if turnaround_hours is not None:
            bucket["completed_orders"] += 1
            bucket["turnaround_hours"].append(turnaround_hours)
        if exceeded_deadline or exceeded_24h:
            bucket["delayed_orders"] += 1

    completed = [a for a in analyses if a.turnaround_hours is not None]
    within_24h = [a for a in completed if not a.exceeded_24h_sla]
    delayed = [a for a in analyses if a.exceeded_deadline or a.exceeded_24h_sla]

    avg_turnaround = (
        _round2(sum(a.turnaround_hours for a in completed if a.turnaround_hours is not None) / len(completed))
        if completed
        else None
    )
    delay_vals = [a.delay_hours for a in delayed if a.delay_hours is not None and a.delay_hours > 0]
    avg_delay = _round2(sum(delay_vals) / len(delay_vals)) if delay_vals else None
    sla_rate = _round2((len(within_24h) / len(completed)) * 100.0) if completed else 0.0

    dept_breakdown: dict[str, dict[str, Any]] = {}
    for dept, stats in dept_stats.items():
        hrs = stats["turnaround_hours"]
        dept_breakdown[dept] = {
            "total_orders": stats["total_orders"],
            "completed_orders": stats["completed_orders"],
            "delayed_orders": stats["delayed_orders"],
            "avg_turnaround_hours": _round2(sum(hrs) / len(hrs)) if hrs else None,
        }

    return TurnaroundSummaryResponse(
        company_id=company_id,
        total_orders=len(analyses),
        completed_orders=len(completed),
        within_24h_count=len(within_24h),
        sla_compliance_rate_pct=sla_rate,
        delayed_orders_count=len(delayed),
        average_turnaround_hours=avg_turnaround,
        average_delay_hours=avg_delay,
        department_breakdown=dept_breakdown,
        delayed_orders=delayed,
        records=analyses,
    )


def calculate_time_box_summary(tasks: list[dict[str, Any]]) -> TimeBoxSummary:
    """Compute time-boxing task completion rates and duration variance."""
    if not tasks:
        return TimeBoxSummary(
            total_tasks=0,
            completed_tasks=0,
            delayed_tasks=0,
            completion_rate_pct=0.0,
            average_duration_variance_minutes=None,
            team_summary={},
        )

    completed = 0
    delayed = 0
    variances: list[float] = []
    team_map: dict[str, dict[str, int]] = {}

    for t in tasks:
        status = str(t.get("completion_status") or "pending").lower()
        team = str(t.get("assigned_team") or "unassigned")
        team_bucket = team_map.setdefault(team, {"total": 0, "completed": 0, "delayed": 0})
        team_bucket["total"] += 1

        if status == "completed":
            completed += 1
            team_bucket["completed"] += 1
        elif status == "delayed":
            delayed += 1
            team_bucket["delayed"] += 1

        est = t.get("estimated_duration_minutes")
        act = t.get("actual_duration_minutes")
        if est is not None and act is not None:
            variances.append(float(act) - float(est))

    return TimeBoxSummary(
        total_tasks=len(tasks),
        completed_tasks=completed,
        delayed_tasks=delayed,
        completion_rate_pct=_round2((completed / len(tasks)) * 100.0),
        average_duration_variance_minutes=_round2(sum(variances) / len(variances)) if variances else None,
        team_summary=team_map,
    )


def calculate_hygiene_summary(inspections: list[dict[str, Any]]) -> HygieneComplianceSummary:
    """Compute factory hygiene compliance rates and areas needing corrective action."""
    if not inspections:
        return HygieneComplianceSummary(
            total_inspections=0,
            pass_count=0,
            warning_count=0,
            fail_count=0,
            compliance_rate_pct=0.0,
            average_hygiene_score=None,
            areas_requiring_action=[],
        )

    pass_cnt = 0
    warn_cnt = 0
    fail_cnt = 0
    scores: list[float] = []
    action_areas: list[dict[str, Any]] = []

    for ins in inspections:
        status = str(ins.get("cleanliness_status") or "").lower()
        score = float(ins.get("hygiene_score") or 0.0)
        scores.append(score)
        if status == "pass":
            pass_cnt += 1
        elif status == "warning":
            warn_cnt += 1
        elif status == "fail":
            fail_cnt += 1

        if status in {"warning", "fail"} or score < 75.0:
            action_areas.append(
                {
                    "factory_area": ins.get("factory_area"),
                    "inspection_date": ins.get("inspection_date"),
                    "cleanliness_status": status,
                    "hygiene_score": _round2(score),
                    "corrective_action": ins.get("corrective_action"),
                    "responsible_team": ins.get("responsible_team"),
                }
            )

    return HygieneComplianceSummary(
        total_inspections=len(inspections),
        pass_count=pass_cnt,
        warning_count=warn_cnt,
        fail_count=fail_cnt,
        compliance_rate_pct=_round2((pass_cnt / len(inspections)) * 100.0),
        average_hygiene_score=_round2(sum(scores) / len(scores)),
        areas_requiring_action=action_areas,
    )


def calculate_worker_satisfaction_summary(feedback_rows: list[dict[str, Any]]) -> WorkerSatisfactionSummary:
    """Compute privacy-safe aggregated worker satisfaction trends."""
    privacy_notice = (
        "Worker satisfaction is aggregated by department and category; individual worker identities are protected."
    )
    if not feedback_rows:
        return WorkerSatisfactionSummary(
            total_responses=0,
            average_satisfaction_score=None,
            department_averages={},
            category_counts={},
            open_follow_ups=0,
            privacy_notice=privacy_notice,
        )

    dept_scores: dict[str, list[float]] = {}
    cat_counts: dict[str, int] = {}
    all_scores: list[float] = []
    open_follow_ups = 0

    for row in feedback_rows:
        score = float(row.get("satisfaction_score") or 0.0)
        dept = str(row.get("department") or "general")
        cat = str(row.get("feedback_category") or "general")
        all_scores.append(score)
        dept_scores.setdefault(dept, []).append(score)
        cat_counts[cat] = cat_counts.get(cat, 0) + 1
        if str(row.get("follow_up_status") or "open").lower() in {"open", "in_review"}:
            open_follow_ups += 1

    dept_avgs = {dept: _round2(sum(vals) / len(vals)) for dept, vals in dept_scores.items()}

    return WorkerSatisfactionSummary(
        total_responses=len(feedback_rows),
        average_satisfaction_score=_round2(sum(all_scores) / len(all_scores)),
        department_averages=dept_avgs,
        category_counts=cat_counts,
        open_follow_ups=open_follow_ups,
        privacy_notice=privacy_notice,
    )
