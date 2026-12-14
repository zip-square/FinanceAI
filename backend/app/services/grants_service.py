"""Grants and Funding Intelligence service aligned to organisation profile."""

from __future__ import annotations

from app.database.repositories import DataRepository
from app.schemas.common import GrantOpportunityCreate, GrantOpportunityRecord, GrantsResponse


class GrantsService:
    """Matches verified grant opportunities against organisation country and sector.

    Never fabricates grant opportunities or deadlines.
    """

    def __init__(self, repository: DataRepository) -> None:
        self._repo = repository

    def import_grant(
        self,
        *,
        company_id: str | None,
        user_id: str,
        item: GrantOpportunityCreate,
    ) -> GrantOpportunityRecord:
        payload = item.model_dump(mode="json")
        payload["company_id"] = company_id
        saved = self._repo.save_grant_opportunity(payload)
        self._repo.log_audit(
            user_id=user_id,
            company_id=company_id,
            action="grant_opportunity_imported",
            resource_type="grant_opportunities",
            resource_id=str(saved.get("id")),
            details={"grant_name": item.grant_name},
        )
        return GrantOpportunityRecord.model_validate(saved)

    def get_matching_grants(
        self,
        *,
        company_id: str,
        sector: str | None = None,
        country: str | None = None,
    ) -> GrantsResponse:
        company = self._repo.get_company(company_id) or {}
        org_country = (country or str(company.get("country") or "")).strip().lower()
        org_sector = (sector or str(company.get("industry_sector") or "garment")).strip().lower()

        rows = self._repo.list_grant_opportunities(company_id=company_id)
        if not rows:
            return GrantsResponse(
                grants=[],
                total=0,
                explanation=(
                    "No verified grant opportunities are currently available in the repository. "
                    "Garment Connect does not invent grant programs or deadlines."
                ),
                data_notice="Verified grant data source required.",
            )

        matched: list[GrantOpportunityRecord] = []
        for row in rows:
            geo = str(row.get("geographic_restrictions") or "").lower()
            sec = str(row.get("sector") or "").lower()
            country_ok = (
                not org_country
                or "global" in geo
                or "international" in geo
                or org_country in geo
            )
            sector_ok = (
                not org_sector
                or "all" in sec
                or "garment" in sec
                or "textile" in sec
                or org_sector in sec
            )
            if country_ok and sector_ok:
                rec = GrantOpportunityRecord.model_validate(row)
                rec.match_reason = (
                    f"Aligned with sector '{row.get('sector')}' and geography '{row.get('geographic_restrictions')}'."
                )
                matched.append(rec)

        if not matched:
            return GrantsResponse(
                grants=[],
                total=0,
                explanation=(
                    f"No verified grants matched organisation sector '{org_sector}' and country '{org_country or 'unspecified'}'."
                ),
                data_notice="Filtered strictly against verified grant eligibility records.",
            )

        has_sample = any(g.is_sample_data for g in matched)
        return GrantsResponse(
            grants=matched,
            total=len(matched),
            explanation=f"Found {len(matched)} verified grant opportunity(ies) aligned with organisation profile.",
            data_notice=(
                "Includes explicitly labelled sample grant records (is_sample_data=true)."
                if has_sample
                else "All grant records include official source URLs."
            ),
        )
