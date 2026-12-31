import asyncio
import time
from dataclasses import dataclass, field

import httpx
import jwt

from app.errors import ApiError

JWKS_TTL_S = 600
JWKS_MIN_REFRESH_S = 30
ALGORITHMS = ["ES256", "RS256", "EdDSA"]
DEMO_USER_ID = "00000000-0000-0000-0000-000000000000"


@dataclass(frozen=True)
class AuthedUser:
    """Create this only in an Authenticator: `id` is the `sub` of a verified token."""

    id: str
    access_token: str = field(default="", repr=False)


class DemoAuthenticator:
    async def __call__(self, authorization: str | None) -> AuthedUser:
        return AuthedUser(DEMO_USER_ID)


class SupabaseAuthenticator:
    """Verifies access tokens against the project's public signing keys."""

    def __init__(self, supabase_url: str, http: httpx.AsyncClient):
        self._issuer = f"{supabase_url}/auth/v1"
        self._http = http
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at = float("-inf")
        self._lock = asyncio.Lock()

    async def __call__(self, authorization: str | None) -> AuthedUser:
        scheme, _, token = (authorization or "").partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise ApiError("unauthorized")
        try:
            key = await self._key(jwt.get_unverified_header(token).get("kid"))
            claims = jwt.decode(
                token,
                key,
                algorithms=ALGORITHMS,
                audience="authenticated",
                issuer=self._issuer,
                options={"require": ["exp", "sub", "iss", "aud"]},
            )
        except jwt.PyJWTError:
            raise ApiError("unauthorized") from None
        return AuthedUser(claims["sub"], token)

    async def _key(self, kid: str | None) -> jwt.PyJWK:
        async with self._lock:
            age = time.monotonic() - self._fetched_at
            if age > JWKS_TTL_S or (kid not in self._keys and age > JWKS_MIN_REFRESH_S):
                try:
                    response = await self._http.get(f"{self._issuer}/.well-known/jwks.json")
                    response.raise_for_status()
                    keys = jwt.PyJWKSet.from_dict(response.json()).keys
                except (httpx.HTTPError, ValueError, jwt.PyJWTError):
                    raise ApiError("storage_unavailable") from None
                self._keys = {k.key_id: k for k in keys if k.key_id}
                self._fetched_at = time.monotonic()
        if kid is None or kid not in self._keys:
            raise ApiError("unauthorized")
        return self._keys[kid]
