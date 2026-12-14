"""Repository data-access layer supporting Supabase PostgreSQL and local test stores."""

from __future__ import annotations

import logging
import threading
import uuid
from datetime import date, datetime, timezone
from typing import Any

from app.database.models import Tables
from app.database.supabase import SupabaseManager
from app.utils.error_handlers import DuplicateRecordError, ExternalServiceError

logger = logging.getLogger("garment_connect.repositories")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _serialize_value(value: Any) -> Any:
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, uuid.UUID):
        return str(value)
    if isinstance(value, list):
        return [_serialize_value(v) for v in value]
    if isinstance(value, dict):
        return {k: _serialize_value(v) for k, v in value.items()}
    return value


def _serialize_record(record: dict[str, Any]) -> dict[str, Any]:
    return {k: _serialize_value(v) for k, v in record.items()}


class InMemoryStore:
    """Thread-safe in-memory store mirroring the 17 PostgreSQL tables for tests and offline dev."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.tables: dict[str, list[dict[str, Any]]] = {name: [] for name in Tables.ALL}

    def clear(self) -> None:
        with self._lock:
            for name in Tables.ALL:
                self.tables[name] = []

    def insert(self, table: str, row: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            item = _serialize_record(dict(row))
            item.setdefault("id", str(uuid.uuid4()))
            item.setdefault("created_at", _now_iso())
            self.tables[table].append(item)
            return dict(item)

    def insert_many(self, table: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        with self._lock:
            inserted = []
            for row in rows:
                inserted.append(self.insert(table, row))
            return inserted

    def select(
        self,
        table: str,
        *,
        filters: dict[str, Any] | None = None,
        or_company_null: str | None = None,
        date_field: str | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        order_by: str | None = None,
        descending: bool = True,
        limit: int | None = None,
    ) -> list[dict[str, Any]]:
        with self._lock:
            rows = [dict(r) for r in self.tables.get(table, [])]
            if filters:
                for key, val in filters.items():
                    rows = [r for r in rows if r.get(key) == _serialize_value(val)]
            if or_company_null is not None:
                rows = [
                    r
                    for r in rows
                    if r.get("company_id") is None or r.get("company_id") == or_company_null
                ]
            if date_field and (start_date or end_date):
                filtered = []
                for r in rows:
                    raw_d = str(r.get(date_field) or "")[:10]
                    if not raw_d:
                        continue
                    try:
                        parsed = date.fromisoformat(raw_d)
                    except ValueError:
                        continue
                    if start_date and parsed < start_date:
                        continue
                    if end_date and parsed > end_date:
                        continue
                    filtered.append(r)
                rows = filtered
            if order_by:
                rows.sort(key=lambda r: str(r.get(order_by) or ""), reverse=descending)
            if limit is not None:
                rows = rows[:limit]
            return rows


class DataRepository:
    """Unified repository enforcing organisation isolation and duplicate protection."""

    def __init__(
        self,
        supabase_manager: SupabaseManager | None = None,
        memory_store: InMemoryStore | None = None,
    ) -> None:
        self._supabase = supabase_manager
        self._memory = memory_store or InMemoryStore()

    @property
    def uses_supabase(self) -> bool:
        if not (self._supabase and self._supabase.is_configured):
            return False
        if self._supabase._settings.ENVIRONMENT == "test":
            return True
        return self._supabase.has_schema_tables()

    def _client(self, access_token: str | None = None) -> Any:
        assert self._supabase is not None
        if access_token:
            return self._supabase.get_user_client(access_token)
        return self._supabase.get_service_client()

    def _select_rows(
        self,
        table: str,
        *,
        filters: dict[str, Any] | None = None,
        or_company_null: str | None = None,
        date_field: str | None = None,
        start_date: date | None = None,
        end_date: date | None = None,
        order_by: str | None = None,
        descending: bool = True,
        limit: int | None = None,
        access_token: str | None = None,
    ) -> list[dict[str, Any]]:
        if not self.uses_supabase:
            return self._memory.select(
                table,
                filters=filters,
                or_company_null=or_company_null,
                date_field=date_field,
                start_date=start_date,
                end_date=end_date,
                order_by=order_by,
                descending=descending,
                limit=limit,
            )

        try:
            query = self._client(access_token).table(table).select("*")
            if filters:
                for key, value in filters.items():
                    query = query.eq(key, _serialize_value(value))
            if or_company_null is not None:
                query = query.or_(f"company_id.is.null,company_id.eq.{or_company_null}")
            if date_field and start_date:
                query = query.gte(date_field, start_date.isoformat())
            if date_field and end_date:
                query = query.lte(date_field, end_date.isoformat())
            if order_by:
                query = query.order(order_by, desc=descending)
            if limit:
                query = query.limit(limit)
            resp = query.execute()
            return list(resp.data or [])
        except Exception as exc:
            err_msg = str(getattr(exc, "message", None) or exc)
            err_code = str(getattr(exc, "code", "") or "")
            logger.error("Supabase select failed on %s (%s): %s", table, err_code or type(exc).__name__, err_msg)
            if err_code == "PGRST205" or "schema cache" in err_msg.lower() or "does not exist" in err_msg.lower():
                raise ExternalServiceError(
                    f"Supabase table '{table}' is missing. Run backend/migrations/schema.sql in your Supabase SQL Editor."
                ) from exc
            raise ExternalServiceError(f"Database query failed on {table}.") from exc

    def _insert_row(
        self,
        table: str,
        payload: dict[str, Any],
        *,
        access_token: str | None = None,
    ) -> dict[str, Any]:
        serialized = _serialize_record(payload)
        if not self.uses_supabase:
            return self._memory.insert(table, serialized)

        try:
            resp = self._client(access_token).table(table).insert(serialized).execute()
            data = resp.data or []
            return dict(data[0]) if data else serialized
        except Exception as exc:
            logger.error("Supabase insert failed on %s: %s", table, type(exc).__name__)
            raise ExternalServiceError(f"Database insert failed on {table}.") from exc

    def _insert_many(
        self,
        table: str,
        rows: list[dict[str, Any]],
        *,
        access_token: str | None = None,
    ) -> list[dict[str, Any]]:
        if not rows:
            return []
        serialized = [_serialize_record(r) for r in rows]
        if not self.uses_supabase:
            return self._memory.insert_many(table, serialized)

        try:
            resp = self._client(access_token).table(table).insert(serialized).execute()
            return list(resp.data or serialized)
        except Exception as exc:
            logger.error("Supabase bulk insert failed on %s: %s", table, type(exc).__name__)
            raise ExternalServiceError(f"Database bulk insert failed on {table}.") from exc

    # ------------------------------------------------------------------
    # Companies & Memberships
    # ------------------------------------------------------------------
    def get_company(self, company_id: str, *, access_token: str | None = None) -> dict[str, Any] | None:
        rows = self._select_rows(
            Tables.COMPANIES,
            filters={"id": company_id},
            limit=1,
            access_token=access_token,
        )
        return rows[0] if rows else None

    def upsert_company(self, company: dict[str, Any]) -> dict[str, Any]:
        existing = self.get_company(str(company["id"]))
        if existing:
            return existing
        return self._insert_row(Tables.COMPANIES, company)

    def get_membership(
        self,
        company_id: str,
        user_id: str,
        *,
        access_token: str | None = None,
    ) -> dict[str, Any] | None:
        rows = self._select_rows(
            Tables.COMPANY_MEMBERS,
            filters={"company_id": company_id, "user_id": user_id, "is_active": True},
            limit=1,
            access_token=access_token,
        )
        return rows[0] if rows else None

    def list_user_memberships(self, user_id: str, *, access_token: str | None = None) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.COMPANY_MEMBERS,
            filters={"user_id": user_id, "is_active": True},
            access_token=access_token,
        )

    def list_company_members(
        self, company_id: str, *, access_token: str | None = None
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.COMPANY_MEMBERS,
            filters={"company_id": company_id},
            order_by="created_at",
            descending=False,
            access_token=access_token,
        )

    def update_company_member(
        self, company_id: str, member_id: str, updates: dict[str, Any]
    ) -> dict[str, Any] | None:
        serialized = _serialize_record(updates)
        if not self.uses_supabase:
            with self._memory._lock:
                for row in self._memory.tables[Tables.COMPANY_MEMBERS]:
                    if row.get("company_id") == company_id and (
                        row.get("id") == member_id or row.get("user_id") == member_id
                    ):
                        row.update(serialized)
                        return dict(row)
            return None

        try:
            resp = (
                self._client()
                .table(Tables.COMPANY_MEMBERS)
                .update(serialized)
                .eq("company_id", company_id)
                .eq("id", member_id)
                .execute()
            )
            data = resp.data or []
            return dict(data[0]) if data else None
        except Exception as exc:
            logger.error("Supabase update failed on company_members: %s", type(exc).__name__)
            raise ExternalServiceError("Database update failed on company_members.") from exc

    def delete_company_member(self, company_id: str, member_id: str) -> bool:
        if not self.uses_supabase:
            with self._memory._lock:
                rows = self._memory.tables[Tables.COMPANY_MEMBERS]
                before = len(rows)
                self._memory.tables[Tables.COMPANY_MEMBERS] = [
                    r
                    for r in rows
                    if not (
                        r.get("company_id") == company_id
                        and (r.get("id") == member_id or r.get("user_id") == member_id)
                    )
                ]
                return len(self._memory.tables[Tables.COMPANY_MEMBERS]) < before

        try:
            resp = (
                self._client()
                .table(Tables.COMPANY_MEMBERS)
                .delete()
                .eq("company_id", company_id)
                .eq("id", member_id)
                .execute()
            )
            return bool(resp.data)
        except Exception as exc:
            logger.error("Supabase delete failed on company_members: %s", type(exc).__name__)
            raise ExternalServiceError("Database delete failed on company_members.") from exc

    def add_company_member(self, member: dict[str, Any]) -> dict[str, Any]:
        existing = self.get_membership(str(member["company_id"]), str(member["user_id"]))
        if existing:
            return existing
        return self._insert_row(Tables.COMPANY_MEMBERS, member)

    # ------------------------------------------------------------------
    # Datasets & Financial Transactions
    # ------------------------------------------------------------------
    def find_dataset_by_hash(self, company_id: str, file_sha256: str) -> dict[str, Any] | None:
        rows = self._select_rows(
            Tables.UPLOADED_DATASETS,
            filters={"company_id": company_id, "file_sha256": file_sha256},
            limit=1,
        )
        return rows[0] if rows else None

    def create_uploaded_dataset(self, record: dict[str, Any]) -> dict[str, Any]:
        existing = self.find_dataset_by_hash(str(record["company_id"]), str(record["file_sha256"]))
        if existing:
            raise DuplicateRecordError(
                "This exact dataset file has already been uploaded for this company.",
                details={"existing_dataset_id": existing.get("id")},
            )
        return self._insert_row(Tables.UPLOADED_DATASETS, record)

    def get_existing_financial_tx_ids(self, company_id: str) -> set[str]:
        rows = self._select_rows(Tables.FINANCIAL_TRANSACTIONS, filters={"company_id": company_id})
        return {str(r["external_transaction_id"]) for r in rows if r.get("external_transaction_id")}

    def save_financial_transactions(
        self, company_id: str, rows: list[dict[str, Any]]
    ) -> tuple[list[dict[str, Any]], int]:
        existing_ids = self.get_existing_financial_tx_ids(company_id)
        to_insert: list[dict[str, Any]] = []
        dup_count = 0
        for row in rows:
            tx_id = str(row.get("external_transaction_id") or "")
            if tx_id in existing_ids:
                dup_count += 1
                continue
            existing_ids.add(tx_id)
            row["company_id"] = company_id
            to_insert.append(row)
        saved = self._insert_many(Tables.FINANCIAL_TRANSACTIONS, to_insert)
        return saved, dup_count

    def list_financial_transactions(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
        access_token: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.FINANCIAL_TRANSACTIONS,
            filters={"company_id": company_id},
            date_field="transaction_date",
            start_date=start_date,
            end_date=end_date,
            order_by="transaction_date",
            descending=False,
            access_token=access_token,
        )

    def save_weekly_financial_summaries(
        self, company_id: str, summaries: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        if not summaries:
            return []
        existing = self._select_rows(
            Tables.WEEKLY_FINANCIAL_SUMMARIES, filters={"company_id": company_id}
        )
        existing_weeks = {str(item.get("week_start")) for item in existing}
        fresh = []
        for s in summaries:
            if str(s.get("week_start")) not in existing_weeks:
                s["company_id"] = company_id
                fresh.append(s)
        return self._insert_many(Tables.WEEKLY_FINANCIAL_SUMMARIES, fresh)

    # ------------------------------------------------------------------
    # Cross-Border Movements
    # ------------------------------------------------------------------
    def get_existing_cross_border_ids(self, company_id: str) -> set[str]:
        rows = self._select_rows(Tables.CROSS_BORDER_MOVEMENTS, filters={"company_id": company_id})
        return {str(r["external_transaction_id"]) for r in rows if r.get("external_transaction_id")}

    def save_cross_border_movements(
        self, company_id: str, rows: list[dict[str, Any]]
    ) -> tuple[list[dict[str, Any]], int]:
        existing_ids = self.get_existing_cross_border_ids(company_id)
        to_insert: list[dict[str, Any]] = []
        dup_count = 0
        for row in rows:
            tx_id = str(row.get("external_transaction_id") or "")
            if tx_id in existing_ids:
                dup_count += 1
                continue
            existing_ids.add(tx_id)
            row["company_id"] = company_id
            to_insert.append(row)
        saved = self._insert_many(Tables.CROSS_BORDER_MOVEMENTS, to_insert)
        return saved, dup_count

    def list_cross_border_movements(
        self,
        company_id: str,
        *,
        start_date: date | None = None,
        end_date: date | None = None,
        access_token: str | None = None,
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.CROSS_BORDER_MOVEMENTS,
            filters={"company_id": company_id},
            date_field="transaction_date",
            start_date=start_date,
            end_date=end_date,
            order_by="transaction_date",
            descending=False,
            access_token=access_token,
        )

    # ------------------------------------------------------------------
    # Operations, Turnaround, Time-Boxing, Hygiene, Worker Feedback
    # ------------------------------------------------------------------
    def save_turnaround_records(self, company_id: str, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        existing = self._select_rows(Tables.TURNAROUND_RECORDS, filters={"company_id": company_id})
        existing_orders = {str(r.get("order_id")) for r in existing}
        fresh = []
        for row in rows:
            if str(row.get("order_id")) in existing_orders:
                continue
            existing_orders.add(str(row.get("order_id")))
            row["company_id"] = company_id
            fresh.append(row)
        return self._insert_many(Tables.TURNAROUND_RECORDS, fresh)

    def list_turnaround_records(
        self, company_id: str, *, start_date: date | None = None, end_date: date | None = None
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.TURNAROUND_RECORDS,
            filters={"company_id": company_id},
            date_field="order_created_at",
            start_date=start_date,
            end_date=end_date,
            order_by="order_created_at",
            descending=True,
        )

    def save_time_box_task(self, company_id: str, task: dict[str, Any]) -> dict[str, Any]:
        task["company_id"] = company_id
        return self._insert_row(Tables.TIME_BOX_TASKS, task)

    def list_time_box_tasks(self, company_id: str) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.TIME_BOX_TASKS,
            filters={"company_id": company_id},
            order_by="deadline",
            descending=True,
        )

    def save_hygiene_inspection(self, company_id: str, inspection: dict[str, Any]) -> dict[str, Any]:
        inspection["company_id"] = company_id
        return self._insert_row(Tables.HYGIENE_INSPECTIONS, inspection)

    def list_hygiene_inspections(
        self, company_id: str, *, start_date: date | None = None, end_date: date | None = None
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.HYGIENE_INSPECTIONS,
            filters={"company_id": company_id},
            date_field="inspection_date",
            start_date=start_date,
            end_date=end_date,
            order_by="inspection_date",
            descending=True,
        )

    def save_worker_feedback(self, company_id: str, feedback: dict[str, Any]) -> dict[str, Any]:
        feedback["company_id"] = company_id
        return self._insert_row(Tables.WORKER_FEEDBACK, feedback)

    def list_worker_feedback(
        self, company_id: str, *, start_date: date | None = None, end_date: date | None = None
    ) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.WORKER_FEEDBACK,
            filters={"company_id": company_id},
            date_field="feedback_date",
            start_date=start_date,
            end_date=end_date,
            order_by="feedback_date",
            descending=True,
        )

    def save_operational_record(self, company_id: str, record: dict[str, Any]) -> dict[str, Any]:
        record["company_id"] = company_id
        return self._insert_row(Tables.OPERATIONAL_RECORDS, record)

    def list_operational_records(self, company_id: str) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.OPERATIONAL_RECORDS,
            filters={"company_id": company_id},
            order_by="record_date",
            descending=True,
        )

    # ------------------------------------------------------------------
    # AI Analysis Reports & Decision Recommendations
    # ------------------------------------------------------------------
    def save_ai_report(self, company_id: str, report: dict[str, Any]) -> dict[str, Any]:
        report["company_id"] = company_id
        return self._insert_row(Tables.AI_ANALYSIS_REPORTS, report)

    def list_ai_reports(self, company_id: str, *, limit: int = 10) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.AI_ANALYSIS_REPORTS,
            filters={"company_id": company_id},
            order_by="created_at",
            descending=True,
            limit=limit,
        )

    def save_decision_recommendations(
        self, company_id: str, report_id: str, items: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        rows = []
        for item in items:
            row = dict(item)
            row["company_id"] = company_id
            row["report_id"] = report_id
            rows.append(row)
        return self._insert_many(Tables.DECISION_RECOMMENDATIONS, rows)

    # ------------------------------------------------------------------
    # Economic Indicators, Research Updates & Grants
    # ------------------------------------------------------------------
    def save_economic_indicator(self, record: dict[str, Any]) -> dict[str, Any]:
        record.setdefault("retrieved_at", _now_iso())
        return self._insert_row(Tables.ECONOMIC_INDICATORS, record)

    def list_economic_indicators(
        self, *, company_id: str | None = None, country: str | None = None
    ) -> list[dict[str, Any]]:
        filters = {"country": country} if country else None
        return self._select_rows(
            Tables.ECONOMIC_INDICATORS,
            filters=filters,
            or_company_null=company_id,
            order_by="period_date",
            descending=True,
        )

    def save_research_update(self, record: dict[str, Any]) -> dict[str, Any]:
        record.setdefault("retrieved_at", _now_iso())
        return self._insert_row(Tables.RESEARCH_UPDATES, record)

    def list_research_updates(
        self, *, company_id: str | None = None, category: str | None = None
    ) -> list[dict[str, Any]]:
        filters = {"category": category} if category else None
        return self._select_rows(
            Tables.RESEARCH_UPDATES,
            filters=filters,
            or_company_null=company_id,
            order_by="published_at",
            descending=True,
        )

    def save_grant_opportunity(self, record: dict[str, Any]) -> dict[str, Any]:
        record.setdefault("retrieved_at", _now_iso())
        return self._insert_row(Tables.GRANT_OPPORTUNITIES, record)

    def list_grant_opportunities(self, *, company_id: str | None = None) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.GRANT_OPPORTUNITIES,
            or_company_null=company_id,
            order_by="application_deadline",
            descending=False,
        )

    # ------------------------------------------------------------------
    # Audit Logging
    # ------------------------------------------------------------------
    def log_audit(
        self,
        *,
        user_id: str,
        action: str,
        resource_type: str,
        company_id: str | None = None,
        resource_id: str | None = None,
        status: str = "success",
        ip_address: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        return self._insert_row(
            Tables.AUDIT_LOGS,
            {
                "company_id": company_id,
                "user_id": user_id,
                "action": action,
                "resource_type": resource_type,
                "resource_id": resource_id,
                "status": status,
                "ip_address": ip_address,
                "details": details or {},
            },
        )

    def list_audit_logs(self, company_id: str, *, limit: int = 50) -> list[dict[str, Any]]:
        return self._select_rows(
            Tables.AUDIT_LOGS,
            filters={"company_id": company_id},
            order_by="created_at",
            descending=True,
            limit=limit,
        )
