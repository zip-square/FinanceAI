"""Reusable CSV and XLSX data validation, cleaning, and ingestion engine."""

from __future__ import annotations

import re
from datetime import date, datetime
from pathlib import Path
from typing import Any, Literal

import openpyxl
import pandas as pd

from app.database.repositories import DataRepository
from app.schemas.financial import DatasetQualityReport, InvalidRowDetail
from app.utils.error_handlers import ValidationError
from app.utils.file_validation import sanitize_cell_text, temporary_upload_file

DatasetKind = Literal["financial_transactions", "cross_border_movements", "operations_data"]

REQUIRED_COLUMNS: dict[DatasetKind, set[str]] = {
    "financial_transactions": {
        "transaction_id",
        "transaction_date",
        "transaction_type",
        "amount",
        "currency",
        "country",
        "payment_status",
    },
    "cross_border_movements": {
        "transaction_id",
        "origin_country",
        "destination_country",
        "currency",
        "amount",
        "transaction_date",
        "status",
    },
    "operations_data": {
        "order_id",
        "production_start",
        "expected_completion",
        "department",
        "status",
    },
}

COLUMN_ALIASES: dict[str, str] = {
    "tx_id": "transaction_id",
    "id": "transaction_id",
    "date": "transaction_date",
    "type": "transaction_type",
    "tx_type": "transaction_type",
    "status": "status",
    "payment_status": "payment_status",
    "supplier_name": "supplier",
    "vendor": "supplier",
    "buyer_name": "buyer",
    "fx_rate": "exchange_rate",
    "rate": "exchange_rate",
    "origin": "origin_country",
    "source_country": "origin_country",
    "destination": "destination_country",
    "dest_country": "destination_country",
    "start_time": "production_start",
    "processing_start": "production_start",
    "expected_completion_at": "expected_completion",
    "actual_completion_at": "actual_completion",
    "hygiene": "hygiene_score",
    "satisfaction_score": "worker_satisfaction_score",
}


def _normalize_col_name(col: Any) -> str:
    raw = str(col).strip().lower()
    raw = re.sub(r"[\s\-/]+", "_", raw)
    raw = re.sub(r"[^a-z0-9_]", "", raw)
    return COLUMN_ALIASES.get(raw, raw)


def _read_dataframe_from_path(path: Path, file_format: str) -> pd.DataFrame:
    if file_format == "csv":
        df = pd.read_csv(path, dtype=object, keep_default_na=True)
        return df

    if file_format == "xlsx":
        # Read via openpyxl in read_only + data_only mode so formulas/macros are never executed
        wb = openpyxl.load_workbook(filename=path, read_only=True, data_only=True)
        try:
            ws = wb.active
            if ws is None:
                raise ValidationError("XLSX workbook contains no active worksheet.")
            rows_iter = ws.iter_rows(values_only=True)
            header = next(rows_iter, None)
            if not header:
                raise ValidationError("XLSX worksheet is empty.")
            headers = [str(h) if h is not None else f"column_{idx}" for idx, h in enumerate(header)]
            data = [list(r) for r in rows_iter]
            return pd.DataFrame(data, columns=headers)
        finally:
            wb.close()

    raise ValidationError(f"Unsupported file format: {file_format}")


def _parse_clean_date(value: Any) -> date | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value).strip()
    if not text or text.lower() in {"nan", "nat", "none", "null"}:
        return None
    try:
        return pd.to_datetime(text, errors="raise").date()
    except Exception:
        return None


def _parse_clean_datetime(value: Any) -> datetime | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, datetime):
        return value
    text = str(value).strip()
    if not text or text.lower() in {"nan", "nat", "none", "null"}:
        return None
    try:
        dt = pd.to_datetime(text, errors="raise")
        return dt.to_pydatetime()
    except Exception:
        return None


def _parse_positive_float(value: Any) -> float | None:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    text = str(value).strip().replace(",", "")
    if not text or text.lower() in {"nan", "none", "null"}:
        return None
    try:
        val = float(text)
        return val if val > 0 else None
    except ValueError:
        return None


class DataProcessingService:
    """Validates, cleans, deduplicates, and persists uploaded datasets."""

    def __init__(self, repository: DataRepository) -> None:
        self._repo = repository

    def process_dataset(
        self,
        *,
        company_id: str,
        user_id: str,
        filename: str,
        file_format: str,
        content: bytes,
        file_sha256: str,
        dataset_type: DatasetKind,
        is_sample_data: bool = False,
    ) -> tuple[dict[str, Any], list[dict[str, Any]], DatasetQualityReport]:
        """Process uploaded CSV/XLSX bytes using temporary file handling and store valid rows."""
        with temporary_upload_file(content, file_format) as tmp_path:
            df = _read_dataframe_from_path(tmp_path, file_format)

        if df.empty:
            raise ValidationError("Uploaded dataset contains no data rows.")

        # Normalize column headers
        normalized_cols = [_normalize_col_name(c) for c in df.columns]
        # Special handling: if cross_border_movements has payment_status instead of status
        if dataset_type == "cross_border_movements" and "status" not in normalized_cols and "payment_status" in normalized_cols:
            normalized_cols = ["status" if c == "payment_status" else c for c in normalized_cols]
        if dataset_type == "financial_transactions" and "payment_status" not in normalized_cols and "status" in normalized_cols:
            normalized_cols = ["payment_status" if c == "status" else c for c in normalized_cols]

        df.columns = normalized_cols

        required = REQUIRED_COLUMNS[dataset_type]
        missing_cols = sorted(required - set(df.columns))
        if missing_cols:
            raise ValidationError(
                f"Missing required columns for {dataset_type}: {', '.join(missing_cols)}.",
                details={"missing_columns": missing_cols, "found_columns": list(df.columns)},
            )

        # Compute missing value counts across required columns
        missing_counts = {
            col: int(df[col].isna().sum() + (df[col].astype(str).str.strip() == "").sum())
            for col in df.columns
        }

        if dataset_type == "financial_transactions":
            valid_rows, invalid_rows, in_file_dups = self._clean_financial_rows(df, is_sample_data)
            dataset_record = self._repo.create_uploaded_dataset(
                {
                    "company_id": company_id,
                    "uploaded_by": user_id,
                    "dataset_type": dataset_type,
                    "filename": filename,
                    "file_format": file_format,
                    "file_sha256": file_sha256,
                    "file_size_bytes": len(content),
                    "total_rows": int(len(df)),
                    "valid_rows": len(valid_rows),
                    "invalid_rows": len(invalid_rows),
                    "duplicate_rows": in_file_dups,
                    "is_sample_data": is_sample_data,
                }
            )
            for r in valid_rows:
                r["dataset_id"] = dataset_record["id"]
            saved_rows, db_dups = self._repo.save_financial_transactions(company_id, valid_rows)

        elif dataset_type == "cross_border_movements":
            valid_rows, invalid_rows, in_file_dups = self._clean_cross_border_rows(df, is_sample_data)
            dataset_record = self._repo.create_uploaded_dataset(
                {
                    "company_id": company_id,
                    "uploaded_by": user_id,
                    "dataset_type": dataset_type,
                    "filename": filename,
                    "file_format": file_format,
                    "file_sha256": file_sha256,
                    "file_size_bytes": len(content),
                    "total_rows": int(len(df)),
                    "valid_rows": len(valid_rows),
                    "invalid_rows": len(invalid_rows),
                    "duplicate_rows": in_file_dups,
                    "is_sample_data": is_sample_data,
                }
            )
            for r in valid_rows:
                r["dataset_id"] = dataset_record["id"]
            saved_rows, db_dups = self._repo.save_cross_border_movements(company_id, valid_rows)

        else:
            valid_rows, invalid_rows, in_file_dups = self._clean_operations_rows(df, is_sample_data)
            dataset_record = self._repo.create_uploaded_dataset(
                {
                    "company_id": company_id,
                    "uploaded_by": user_id,
                    "dataset_type": dataset_type,
                    "filename": filename,
                    "file_format": file_format,
                    "file_sha256": file_sha256,
                    "file_size_bytes": len(content),
                    "total_rows": int(len(df)),
                    "valid_rows": len(valid_rows),
                    "invalid_rows": len(invalid_rows),
                    "duplicate_rows": in_file_dups,
                    "is_sample_data": is_sample_data,
                }
            )
            saved_rows = self._repo.save_turnaround_records(company_id, valid_rows)
            db_dups = len(valid_rows) - len(saved_rows)

        quality = DatasetQualityReport(
            total_rows_read=int(len(df)),
            valid_rows_count=len(valid_rows),
            invalid_rows_count=len(invalid_rows),
            duplicate_rows_in_file=in_file_dups,
            duplicate_rows_in_db=db_dups,
            missing_value_counts=missing_counts,
            invalid_rows=invalid_rows[:50],
        )
        return dataset_record, saved_rows, quality

    @staticmethod
    def _clean_financial_rows(
        df: pd.DataFrame, is_sample_data: bool
    ) -> tuple[list[dict[str, Any]], list[InvalidRowDetail], int]:
        valid: list[dict[str, Any]] = []
        invalid: list[InvalidRowDetail] = []
        seen_ids: set[str] = set()
        dup_count = 0

        for idx, row in enumerate(df.to_dict(orient="records"), start=2):
            tx_id = sanitize_cell_text(row.get("transaction_id"))
            tx_date = _parse_clean_date(row.get("transaction_date"))
            tx_type = sanitize_cell_text(row.get("transaction_type")).lower()
            amount = _parse_positive_float(row.get("amount"))
            currency = sanitize_cell_text(row.get("currency")).upper()
            country = sanitize_cell_text(row.get("country"))
            payment_status = sanitize_cell_text(row.get("payment_status")).lower() or "completed"

            errors: list[str] = []
            if not tx_id:
                errors.append("missing transaction_id")
            if tx_date is None:
                errors.append("invalid transaction_date")
            if tx_type not in {"incoming", "outgoing"}:
                errors.append("transaction_type must be 'incoming' or 'outgoing'")
            if amount is None:
                errors.append("amount must be a positive number")
            if len(currency) < 3 or len(currency) > 10:
                errors.append("invalid currency code")
            if not country:
                errors.append("missing country")

            if errors:
                invalid.append(
                    InvalidRowDetail(
                        row_number=idx,
                        reason="; ".join(errors),
                        raw_preview={"transaction_id": tx_id, "amount": str(row.get("amount"))},
                    )
                )
                continue

            if tx_id in seen_ids:
                dup_count += 1
                continue
            seen_ids.add(tx_id)

            fx_rate = _parse_positive_float(row.get("exchange_rate"))
            valid.append(
                {
                    "external_transaction_id": tx_id,
                    "transaction_date": tx_date.isoformat(),
                    "transaction_type": tx_type,
                    "amount": round(amount, 4),
                    "currency": currency,
                    "exchange_rate": fx_rate,
                    "country": country,
                    "supplier": sanitize_cell_text(row.get("supplier")) or None,
                    "buyer": sanitize_cell_text(row.get("buyer")) or None,
                    "category": sanitize_cell_text(row.get("category")) or "general",
                    "payment_status": payment_status,
                    "expected_date": _parse_clean_date(row.get("expected_date")).isoformat()
                    if _parse_clean_date(row.get("expected_date"))
                    else None,
                    "actual_settlement_date": _parse_clean_date(row.get("actual_settlement_date")).isoformat()
                    if _parse_clean_date(row.get("actual_settlement_date"))
                    else None,
                    "is_sample_data": is_sample_data,
                }
            )

        return valid, invalid, dup_count

    @staticmethod
    def _clean_cross_border_rows(
        df: pd.DataFrame, is_sample_data: bool
    ) -> tuple[list[dict[str, Any]], list[InvalidRowDetail], int]:
        valid: list[dict[str, Any]] = []
        invalid: list[InvalidRowDetail] = []
        seen_ids: set[str] = set()
        dup_count = 0

        for idx, row in enumerate(df.to_dict(orient="records"), start=2):
            tx_id = sanitize_cell_text(row.get("transaction_id"))
            origin = sanitize_cell_text(row.get("origin_country"))
            dest = sanitize_cell_text(row.get("destination_country"))
            currency = sanitize_cell_text(row.get("currency")).upper()
            amount = _parse_positive_float(row.get("amount"))
            tx_date = _parse_clean_date(row.get("transaction_date"))
            status = sanitize_cell_text(row.get("status")).lower() or "completed"

            errors: list[str] = []
            if not tx_id:
                errors.append("missing transaction_id")
            if not origin:
                errors.append("missing origin_country")
            if not dest:
                errors.append("missing destination_country")
            if len(currency) < 3 or len(currency) > 10:
                errors.append("invalid currency")
            if amount is None:
                errors.append("amount must be positive")
            if tx_date is None:
                errors.append("invalid transaction_date")

            if errors:
                invalid.append(
                    InvalidRowDetail(
                        row_number=idx,
                        reason="; ".join(errors),
                        raw_preview={"transaction_id": tx_id, "destination": dest},
                    )
                )
                continue

            if tx_id in seen_ids:
                dup_count += 1
                continue
            seen_ids.add(tx_id)

            valid.append(
                {
                    "external_transaction_id": tx_id,
                    "origin_country": origin,
                    "destination_country": dest,
                    "currency": currency,
                    "amount": round(amount, 4),
                    "exchange_rate": _parse_positive_float(row.get("exchange_rate")),
                    "transaction_date": tx_date.isoformat(),
                    "status": status,
                    "category": sanitize_cell_text(row.get("category")) or "supplier_payment",
                    "is_sample_data": is_sample_data,
                }
            )

        return valid, invalid, dup_count

    @staticmethod
    def _clean_operations_rows(
        df: pd.DataFrame, is_sample_data: bool
    ) -> tuple[list[dict[str, Any]], list[InvalidRowDetail], int]:
        valid: list[dict[str, Any]] = []
        invalid: list[InvalidRowDetail] = []
        seen_ids: set[str] = set()
        dup_count = 0

        for idx, row in enumerate(df.to_dict(orient="records"), start=2):
            order_id = sanitize_cell_text(row.get("order_id"))
            start_dt = _parse_clean_datetime(row.get("production_start"))
            exp_dt = _parse_clean_datetime(row.get("expected_completion"))
            act_dt = _parse_clean_datetime(row.get("actual_completion"))
            dept = sanitize_cell_text(row.get("department"))
            status = sanitize_cell_text(row.get("status")).lower() or "in_progress"

            errors: list[str] = []
            if not order_id:
                errors.append("missing order_id")
            if start_dt is None:
                errors.append("invalid production_start")
            if exp_dt is None:
                errors.append("invalid expected_completion")
            if not dept:
                errors.append("missing department")

            if errors:
                invalid.append(
                    InvalidRowDetail(
                        row_number=idx,
                        reason="; ".join(errors),
                        raw_preview={"order_id": order_id},
                    )
                )
                continue

            if order_id in seen_ids:
                dup_count += 1
                continue
            seen_ids.add(order_id)

            valid.append(
                {
                    "order_id": order_id,
                    "department": dept,
                    "order_created_at": start_dt.isoformat(),
                    "processing_started_at": start_dt.isoformat(),
                    "expected_completion_at": exp_dt.isoformat(),
                    "actual_completion_at": act_dt.isoformat() if act_dt else None,
                    "status": status,
                    "sla_hours": 24.0,
                    "is_sample_data": is_sample_data,
                }
            )

        return valid, invalid, dup_count
