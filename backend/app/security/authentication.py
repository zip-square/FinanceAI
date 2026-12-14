"""Independent Supabase JWT verification supporting asymmetric JWKS and HS256 secrets."""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any

import jwt
from jwt import InvalidTokenError, PyJWKClient

from app.config import Settings, get_settings
from app.utils.error_handlers import AuthenticationError

logger = logging.getLogger("garment_connect.auth")

ALLOWED_ASYMMETRIC_ALGS = ("ES256", "RS256", "ES384", "RS384")
ALLOWED_SYMMETRIC_ALGS = ("HS256",)


@dataclass(slots=True)
class AuthenticatedUser:
    """Verified user identity extracted exclusively from validated JWT claims."""

    user_id: str
    email: str | None = None
    token_role: str = "authenticated"
    access_token: str = ""
    claims: dict[str, Any] = field(default_factory=dict)


class SupabaseJWTVerifier:
    """Verifies Supabase Access Tokens using JWKS signing keys or configured JWT secret."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()
        self._jwk_client: PyJWKClient | None = None

    def _get_jwk_client(self) -> PyJWKClient:
        jwks_url = self._settings.effective_jwks_url
        if not jwks_url:
            raise AuthenticationError("Supabase JWKS URL is not configured for asymmetric token verification.")
        if self._jwk_client is None:
            self._jwk_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=300)
        return self._jwk_client

    def verify_token(self, token: str) -> AuthenticatedUser:
        """Validate JWT signature, expiry, audience, and subject claim."""
        if not token or not token.strip():
            raise AuthenticationError("Bearer token is missing.")

        raw_token = token.strip()
        try:
            header = jwt.get_unverified_header(raw_token)
        except InvalidTokenError as exc:
            raise AuthenticationError("Malformed JWT header.") from exc

        alg = str(header.get("alg") or "").upper()
        if not alg or alg == "NONE":
            raise AuthenticationError("Unsupported or insecure JWT signing algorithm.")

        audience = self._settings.SUPABASE_JWT_AUDIENCE or None
        decode_options = {
            "require": ["exp", "sub"],
            "verify_aud": bool(audience),
        }

        try:
            if alg in ALLOWED_ASYMMETRIC_ALGS:
                jwk_client = self._get_jwk_client()
                signing_key = jwk_client.get_signing_key_from_jwt(raw_token)
                payload = jwt.decode(
                    raw_token,
                    signing_key.key,
                    algorithms=[alg],
                    audience=audience,
                    options=decode_options,
                )
            elif alg in ALLOWED_SYMMETRIC_ALGS:
                jwt_secret = self._settings.get_secret("SUPABASE_JWT_SECRET")
                if not jwt_secret:
                    raise AuthenticationError(
                        "Symmetric JWT verification is not configured on the backend."
                    )
                payload = jwt.decode(
                    raw_token,
                    jwt_secret,
                    algorithms=["HS256"],
                    audience=audience,
                    options=decode_options,
                )
            else:
                raise AuthenticationError(f"Unsupported JWT signing algorithm '{alg}'.")
        except AuthenticationError:
            raise
        except jwt.ExpiredSignatureError as exc:
            raise AuthenticationError("Authentication token has expired.") from exc
        except InvalidTokenError as exc:
            logger.warning("JWT verification failed: %s", type(exc).__name__)
            raise AuthenticationError("Invalid authentication token.") from exc
        except Exception as exc:
            logger.warning("JWT key resolution error: %s", type(exc).__name__)
            raise AuthenticationError("Unable to verify authentication signing key.") from exc

        user_id = str(payload.get("sub") or "").strip()
        if not user_id:
            raise AuthenticationError("Token is missing subject identity claim.")

        return AuthenticatedUser(
            user_id=user_id,
            email=payload.get("email"),
            token_role=str(payload.get("role") or "authenticated"),
            access_token=raw_token,
            claims=payload,
        )
