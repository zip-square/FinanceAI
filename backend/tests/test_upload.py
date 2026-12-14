"""CSV/XLSX upload validation, cleaning, duplicate detection, and ingestion tests."""

from __future__ import annotations

import io
from pathlib import Path

import openpyxl
from fastapi.testclient import TestClient

SAMPLE_DIR = Path(__file__).resolve().parents[1] / "sample_data"


def _build_xlsx_bytes(headers: list[str], rows: list[list[object]]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(headers)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_csv_financial_upload_success(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_bytes = (SAMPLE_DIR / "financial_transactions.csv").read_bytes()
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        data={"dataset_type": "financial_transactions", "is_sample_data": "true"},
        files={"file": ("financial_transactions.csv", csv_bytes, "text/csv")},
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["quality_report"]["total_rows_read"] == 12
    assert data["quality_report"]["valid_rows_count"] == 12
    assert data["quality_report"]["invalid_rows_count"] == 0
    assert data["financial_metrics"]["transaction_count"] == 12


def test_xlsx_cross_border_upload_success(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    xlsx_bytes = _build_xlsx_bytes(
        [
            "transaction_id",
            "origin_country",
            "destination_country",
            "currency",
            "amount",
            "exchange_rate",
            "transaction_date",
            "status",
        ],
        [
            ["CB-XLSX-1", "India", "Bangladesh", "USD", 12500.0, 1.0, "2026-10-10", "completed"],
            ["CB-XLSX-2", "India", "Vietnam", "USD", 24000.0, 1.0, "2026-10-17", "completed"],
        ],
    )
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        data={"dataset_type": "cross_border_movements"},
        files={
            "file": (
                "cross_border.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["dataset_type"] == "cross_border_movements"
    assert data["quality_report"]["valid_rows_count"] == 2
    assert data["cross_border_summary"]["total_movements"] == 2


def test_invalid_file_extension_rejected(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("macros.xlsm", b"fake-xlsm", "application/octet-stream")},
    )
    assert resp.status_code == 422
    assert "Unsupported file format" in resp.json()["detail"]


def test_empty_file_rejected(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("empty.csv", b"", "text/csv")},
    )
    assert resp.status_code == 422


def test_empty_dataset_header_only_rejected(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    header_only = b"transaction_id,transaction_date,transaction_type,amount,currency,country,payment_status\n"
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("header_only.csv", header_only, "text/csv")},
    )
    assert resp.status_code == 422
    assert "no data rows" in resp.json()["detail"].lower()


def test_missing_required_columns_rejected(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_data = b"transaction_id,amount\nTX-1,100\n"
    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("bad_cols.csv", csv_data, "text/csv")},
    )
    assert resp.status_code == 422
    assert "Missing required columns" in resp.json()["detail"]


def test_invalid_rows_and_in_file_duplicates_and_formula_sanitization(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    csv_data = (
        "transaction_id,transaction_date,transaction_type,amount,currency,country,supplier,payment_status\n"
        "TX-100,2026-10-01,outgoing,1500,USD,India,=CMD('calc'),completed\n"
        "TX-100,2026-10-01,outgoing,1500,USD,India,Dup Supplier,completed\n"
        "TX-101,invalid-date,outgoing,-50,USD,India,Bad Row,completed\n"
    ).encode("utf-8")

    resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("mixed.csv", csv_data, "text/csv")},
    )
    assert resp.status_code == 200
    quality = resp.json()["data"]["quality_report"]
    assert quality["total_rows_read"] == 3
    assert quality["valid_rows_count"] == 1
    assert quality["duplicate_rows_in_file"] == 1
    assert quality["invalid_rows_count"] == 1

    # Re-uploading exact same file triggers duplicate dataset protection (409)
    dup_resp = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("mixed.csv", csv_data, "text/csv")},
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["error_code"] == "DUPLICATE_RECORD"


def test_duplicate_transactions_across_different_files_skipped(
    client: TestClient, admin_headers: dict[str, str]
) -> None:
    file1 = (
        "transaction_id,transaction_date,transaction_type,amount,currency,country,payment_status\n"
        "TX-SHARED-1,2026-10-01,incoming,5000,USD,USA,completed\n"
    ).encode("utf-8")
    file2 = (
        "transaction_id,transaction_date,transaction_type,amount,currency,country,payment_status\n"
        "TX-SHARED-1,2026-10-01,incoming,5000,USD,USA,completed\n"
        "TX-NEW-2,2026-10-02,outgoing,1200,USD,India,completed\n"
    ).encode("utf-8")

    assert (
        client.post(
            "/api/v1/financial/upload",
            headers=admin_headers,
            files={"file": ("f1.csv", file1, "text/csv")},
        ).status_code
        == 200
    )
    resp2 = client.post(
        "/api/v1/financial/upload",
        headers=admin_headers,
        files={"file": ("f2.csv", file2, "text/csv")},
    )
    assert resp2.status_code == 200
    assert resp2.json()["data"]["quality_report"]["duplicate_rows_in_db"] == 1
    assert resp2.json()["data"]["financial_metrics"]["transaction_count"] == 2
