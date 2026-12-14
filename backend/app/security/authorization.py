"""Organisation-level access control and RBAC enforcement."""

from __future__ import annotations

from dataclasses import dataclass

from app.database.repositories import DataRepository
from app.security.authentication import AuthenticatedUser
from app.security.permissions import Permission, has_permission
from app.utils.error_handlers import AuthorizationError


@dataclass(slots=True)
class AuthorizedContext:
    """Verified user + organisation + DB-backed role context."""

    user: AuthenticatedUser
    company_id: str
    role: str


def resolve_authorized_context(
    *,
    user: AuthenticatedUser,
    requested_company_id: str | None,
    repository: DataRepository,
) -> AuthorizedContext:
    """Verify that the authenticated user belongs to the target organisation and retrieve their DB role.

    Never trusts company_id or role supplied by the client without database verification.
    """
    if requested_company_id:
        membership = repository.get_membership(
            requested_company_id,
            user.user_id,
            access_token=user.access_token or None,
        )
        if not membership or not membership.get("is_active", True):
            repository.log_audit(
                user_id=user.user_id,
                company_id=requested_company_id,
                action="unauthorized_company_access_attempt",
                resource_type="company_members",
                status="denied",
            )
            raise AuthorizationError(
                "You do not have active membership access to the requested organisation."
            )
        return AuthorizedContext(
            user=user,
            company_id=str(membership["company_id"]),
            role=str(membership["role"]),
        )

    memberships = repository.list_user_memberships(
        user.user_id,
        access_token=user.access_token or None,
    )
    if not memberships:
        raise AuthorizationError("No active organisation membership found for this user.")

    if len(memberships) > 1:
        raise AuthorizationError(
            "User belongs to multiple organisations. Specify a valid X-Company-ID header."
        )

    membership = memberships[0]
    return AuthorizedContext(
        user=user,
        company_id=str(membership["company_id"]),
        role=str(membership["role"]),
    )


def enforce_permission(auth_ctx: AuthorizedContext, permission: Permission) -> None:
    """Verify the user's DB-backed role has the required permission."""
    if not has_permission(auth_ctx.role, permission):
        raise AuthorizationError(
            f"Role '{auth_ctx.role}' lacks permission '{permission.value}'."
        )
