"""Role-based access control (RBAC) permission definitions."""

from __future__ import annotations

from enum import Enum


class Role(str, Enum):
    OWNER = "owner"
    ADMIN = "admin"
    MANAGER = "manager"
    ANALYST = "analyst"
    VIEWER = "viewer"
    WORKER = "worker"


class Permission(str, Enum):
    DASHBOARD_READ = "dashboard:read"
    FINANCIAL_READ = "financial:read"
    FINANCIAL_UPLOAD = "financial:upload"
    FINANCIAL_ANALYZE = "financial:analyze"
    OPERATIONS_READ = "operations:read"
    OPERATIONS_WRITE = "operations:write"
    WORKER_FEEDBACK_SUBMIT = "worker_feedback:submit"
    WORKER_FEEDBACK_AGGREGATE_READ = "worker_feedback:aggregate_read"
    DECISION_SUPPORT = "decision_support:run"
    AI_ANALYZE = "ai:analyze"
    INTELLIGENCE_READ = "intelligence:read"
    INTELLIGENCE_WRITE = "intelligence:write"
    AUDIT_READ = "audit:read"
    ADMIN_USERS = "admin:users"


ROLE_PERMISSIONS: dict[Role, set[Permission]] = {
    Role.OWNER: set(Permission),
    Role.ADMIN: set(Permission),
    Role.MANAGER: {
        Permission.DASHBOARD_READ,
        Permission.FINANCIAL_READ,
        Permission.FINANCIAL_UPLOAD,
        Permission.FINANCIAL_ANALYZE,
        Permission.OPERATIONS_READ,
        Permission.OPERATIONS_WRITE,
        Permission.WORKER_FEEDBACK_SUBMIT,
        Permission.WORKER_FEEDBACK_AGGREGATE_READ,
        Permission.DECISION_SUPPORT,
        Permission.AI_ANALYZE,
        Permission.INTELLIGENCE_READ,
        Permission.INTELLIGENCE_WRITE,
    },
    Role.ANALYST: {
        Permission.DASHBOARD_READ,
        Permission.FINANCIAL_READ,
        Permission.FINANCIAL_UPLOAD,
        Permission.FINANCIAL_ANALYZE,
        Permission.OPERATIONS_READ,
        Permission.DECISION_SUPPORT,
        Permission.AI_ANALYZE,
        Permission.INTELLIGENCE_READ,
    },
    Role.VIEWER: {
        Permission.DASHBOARD_READ,
        Permission.FINANCIAL_READ,
        Permission.OPERATIONS_READ,
        Permission.INTELLIGENCE_READ,
    },
    Role.WORKER: {
        Permission.WORKER_FEEDBACK_SUBMIT,
        Permission.OPERATIONS_READ,
    },
}


def has_permission(role_name: str, permission: Permission) -> bool:
    """Return True if the verified database role grants the requested permission."""
    try:
        role = Role(role_name.strip().lower())
    except ValueError:
        return False
    return permission in ROLE_PERMISSIONS.get(role, set())
