"""Economic Indicators and Textile Technology Research Intelligence service."""

from __future__ import annotations

from typing import Any

from app.database.repositories import DataRepository
from app.schemas.common import (
    EconomicIndicatorCreate,
    EconomicIndicatorRecord,
    EconomicIndicatorsResponse,
    ResearchUpdateCreate,
    ResearchUpdateRecord,
    ResearchUpdatesResponse,
)


class ResearchService:
    """Manages verified economic indicators and garment/textile technology research updates.

    Never fabricates live news, publications, or current economic numbers.
    """

    def __init__(self, repository: DataRepository) -> None:
        self._repo = repository

    def import_economic_indicator(
        self,
        *,
        company_id: str | None,
        user_id: str,
        item: EconomicIndicatorCreate,
    ) -> EconomicIndicatorRecord:
        payload = item.model_dump(mode="json")
        payload["company_id"] = company_id
        saved = self._repo.save_economic_indicator(payload)
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="economic_indicator_imported",
            resource_type="economic_indicators",
            resource_id=str(saved.get("id")),
            details={"indicator_name": item.indicator_name, "source_name": item.source_name},
        )
        return EconomicIndicatorRecord.model_validate(saved)

    def get_economic_indicators(
        self,
        *,
        company_id: str,
        country: str | None = None,
    ) -> EconomicIndicatorsResponse:
        rows = self._repo.list_economic_indicators(company_id=company_id, country=country)
        records = [EconomicIndicatorRecord.model_validate(r) for r in rows]
        has_sample = any(r.is_sample_data for r in records)

        missing: list[str] = []
        if not records:
            missing.append(
                "No verified economic indicators have been imported yet. Import official central bank or trade datasets."
            )
            notice = "No economic indicator records found. Live indicators are not fabricated."
        elif has_sample:
            notice = "Contains explicitly labelled synthetic demo records (is_sample_data=true) alongside any verified imports."
        else:
            notice = "All returned economic indicators come from imported verified sources with retrieval timestamps."

        return EconomicIndicatorsResponse(
            indicators=records,
            total=len(records),
            data_notice=notice,
            missing_information=missing,
        )

    def import_research_update(
        self,
        *,
        company_id: str | None,
        user_id: str,
        item: ResearchUpdateCreate,
    ) -> ResearchUpdateRecord:
        payload = item.model_dump(mode="json")
        payload["company_id"] = company_id
        saved = self._repo.save_research_update(payload)
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="research_update_imported",
            resource_type="research_updates",
            resource_id=str(saved.get("id")),
            details={"title": item.title, "source_name": item.source_name},
        )
        return ResearchUpdateRecord.model_validate(saved)

    def get_research_updates(
        self,
        *,
        company_id: str,
        category: str | None = None,
    ) -> ResearchUpdatesResponse:
        rows = self._repo.list_research_updates(company_id=company_id, category=category)
        records = [ResearchUpdateRecord.model_validate(r) for r in rows]
        has_sample = any(r.is_sample_data for r in records)

        missing: list[str] = []
        if not records:
            missing.append(
                "No verified research updates available. Import verified textile technology or sustainability sources."
            )
            notice = "No research updates found. Live news or publications are never fabricated."
        elif has_sample:
            notice = "Includes clearly labelled sample research records (is_sample_data=true) for demo evaluation."
        else:
            notice = "All research updates originate from verified imported sources."

        return ResearchUpdatesResponse(
            updates=records,
            total=len(records),
            data_notice=notice,
            missing_information=missing,
        )
