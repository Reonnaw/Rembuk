"""The only module that uses the Supabase secret key.

The key bypasses Row Level Security, so this module is the boundary:

- It reaches four tables, two functions and one storage bucket. Everything else raises.
- Every method takes an AuthedUser, whose id comes from a verified token, and filters on it.
  `search_cache` has no owner: it holds public search results and is never sent to a client.
"""

import uuid
from datetime import UTC, datetime
from typing import Any, Protocol

import httpx
from pydantic import BaseModel

from app.auth import AuthedUser
from app.config import Settings
from app.errors import ApiError
from app.models.proposals import Listing, NewProposal, ProposalRow, payload_hash

TABLES = frozenset({"agent_results", "action_proposals", "listings", "search_cache"})
FUNCTIONS = frozenset({"open_proposal", "publish_listing"})
PREVIEW_BUCKET = "listing-images"
PREVIEW_CACHE_S = 300
KNOWN_ERRORS = {
    "not_found",
    "proposal_changed",
    "not_approved",
    "price_missing",
    "contact_missing",
    "listing_exists",
}


class AgentResultRow(BaseModel):
    discussion_id: str
    request_key: str
    agent: str
    data: dict[str, Any]
    message_body: str | None = None
    market_notes: list[dict[str, Any]] = []
    model: str


class CachedSearch(BaseModel):
    results: list[dict[str, Any]]
    retrieved_at: datetime


class Repository(Protocol):
    async def list_results(self, user: AuthedUser, discussion_id: str) -> list[AgentResultRow]:
        """Oldest first."""
        ...

    async def save_result(self, user: AuthedUser, row: AgentResultRow) -> None: ...

    async def open_proposal(
        self, user: AuthedUser, new: NewProposal, base_id: str | None = None
    ) -> ProposalRow: ...

    async def get_proposal(self, user: AuthedUser, proposal_id: str) -> ProposalRow: ...

    async def find_proposal(
        self, user: AuthedUser, discussion_id: str, request_key: str
    ) -> ProposalRow | None:
        """The newest proposal for this request."""
        ...

    async def approve_proposal(
        self, user: AuthedUser, proposal_id: str, expected_hash: str
    ) -> ProposalRow: ...

    async def reject_proposal(self, user: AuthedUser, proposal_id: str) -> ProposalRow: ...

    async def publish(
        self, user: AuthedUser, proposal_id: str, expected_hash: str, image_path: str | None
    ) -> Listing: ...

    async def get_listing(self, user: AuthedUser, listing_id: str) -> Listing: ...

    async def withdraw_listing(self, user: AuthedUser, listing_id: str) -> Listing: ...

    async def clear_listing_image(self, user: AuthedUser, listing_id: str) -> Listing: ...

    async def add_preview(self, user: AuthedUser, jpeg: bytes) -> str: ...

    async def delete_preview(self, user: AuthedUser, path: str) -> None: ...

    async def get_cached_search(self, user: AuthedUser, key: str) -> CachedSearch | None: ...

    async def cache_search(
        self, user: AuthedUser, key: str, results: list[dict[str, Any]]
    ) -> None: ...


def _now() -> str:
    return datetime.now(UTC).isoformat()


class SupabaseRepository:
    def __init__(self, settings: Settings, http: httpx.AsyncClient):
        key = settings.supabase_secret_key.get_secret_value()
        self._url = settings.supabase_url
        self._http = http
        self._headers = {"apikey": key}
        if not key.startswith("sb_secret_"):
            # A legacy service_role key is a JWT and also belongs in Authorization.
            self._headers["Authorization"] = f"Bearer {key}"

    async def _send(self, method: str, path: str, **kwargs: Any) -> httpx.Response:
        headers = {**self._headers, **kwargs.pop("headers", {})}
        try:
            response = await self._http.request(
                method, f"{self._url}{path}", headers=headers, **kwargs
            )
        except httpx.HTTPError:
            raise ApiError("storage_unavailable") from None
        if response.is_success:
            return response
        try:
            message = response.json().get("message")
        except (ValueError, AttributeError):
            message = None
        raise ApiError(message if message in KNOWN_ERRORS else "storage_unavailable")

    async def _rest(
        self,
        method: str,
        table: str,
        user: AuthedUser | None,
        params: dict[str, str] | None = None,
        json: Any = None,
        prefer: str = "return=representation",
    ) -> list[dict[str, Any]]:
        """`user` is None only for search_cache. For all other tables it is added to the request."""
        if table not in TABLES:
            raise PermissionError(f"The repository may not use {table}.")
        params = dict(params or {})
        if table != "search_cache":
            if user is None or not user.id:
                raise PermissionError(f"{table} needs a verified user.")
            if method == "POST":
                json = {**json, "user_id": user.id}
            else:
                params["user_id"] = f"eq.{user.id}"
        response = await self._send(
            method, f"/rest/v1/{table}", params=params, json=json, headers={"Prefer": prefer}
        )
        return response.json() if response.content else []

    async def _call(self, function: str, user: AuthedUser, **args: Any) -> dict[str, Any]:
        if function not in FUNCTIONS:
            raise PermissionError(f"The repository may not call {function}.")
        if not user.id:
            raise PermissionError(f"{function} needs a verified user.")
        response = await self._send(
            "POST", f"/rest/v1/rpc/{function}", json={"p_user_id": user.id, **args}
        )
        return response.json()

    async def list_results(self, user, discussion_id):
        rows = await self._rest(
            "GET",
            "agent_results",
            user,
            {"discussion_id": f"eq.{discussion_id}", "select": "*", "order": "created_at"},
        )
        return [AgentResultRow.model_validate(row) for row in rows]

    async def save_result(self, user, row):
        await self._rest(
            "POST",
            "agent_results",
            user,
            {"on_conflict": "discussion_id,request_key,agent"},
            row.model_dump(mode="json"),
            prefer="return=minimal,resolution=ignore-duplicates",
        )

    async def open_proposal(self, user, new, base_id=None):
        row = await self._call(
            "open_proposal",
            user,
            p_discussion_id=new.discussion_id,
            p_artwork_id=new.artwork_id,
            p_request_key=new.request_key,
            p_origin=new.origin,
            p_payload=new.payload.model_dump(mode="json"),
            p_payload_hash=payload_hash(new.payload),
            p_price_range=new.price_range and new.price_range.model_dump(mode="json"),
            p_base_id=base_id,
        )
        return ProposalRow.model_validate(row)

    async def get_proposal(self, user, proposal_id):
        rows = await self._rest(
            "GET", "action_proposals", user, {"id": f"eq.{proposal_id}", "select": "*"}
        )
        if not rows:
            raise ApiError("not_found")
        return ProposalRow.model_validate(rows[0])

    async def find_proposal(self, user, discussion_id, request_key):
        rows = await self._rest(
            "GET",
            "action_proposals",
            user,
            {
                "discussion_id": f"eq.{discussion_id}",
                "request_key": f"eq.{request_key}",
                "select": "*",
                "order": "created_at.desc",
                "limit": "1",
            },
        )
        return ProposalRow.model_validate(rows[0]) if rows else None

    async def approve_proposal(self, user, proposal_id, expected_hash):
        now = _now()
        rows = await self._rest(
            "PATCH",
            "action_proposals",
            user,
            {
                "id": f"eq.{proposal_id}",
                "payload_hash": f"eq.{expected_hash}",
                "status": "in.(proposed,approved)",
                "expires_at": f"gt.{now}",
            },
            {"status": "approved", "approved_at": now},
        )
        if not rows:
            raise ApiError("proposal_changed")
        return ProposalRow.model_validate(rows[0])

    async def reject_proposal(self, user, proposal_id):
        rows = await self._rest(
            "PATCH",
            "action_proposals",
            user,
            {"id": f"eq.{proposal_id}", "status": "in.(proposed,approved)"},
            {"status": "rejected"},
        )
        if not rows:
            raise ApiError("proposal_changed")
        return ProposalRow.model_validate(rows[0])

    async def publish(self, user, proposal_id, expected_hash, image_path):
        row = await self._call(
            "publish_listing",
            user,
            p_proposal_id=proposal_id,
            p_payload_hash=expected_hash,
            p_image_path=image_path,
        )
        return Listing.model_validate(row)

    async def get_listing(self, user, listing_id):
        rows = await self._rest("GET", "listings", user, {"id": f"eq.{listing_id}", "select": "*"})
        if not rows:
            raise ApiError("not_found")
        return Listing.model_validate(rows[0])

    async def withdraw_listing(self, user, listing_id):
        rows = await self._rest(
            "PATCH",
            "listings",
            user,
            {"id": f"eq.{listing_id}", "status": "eq.published"},
            {"status": "withdrawn", "withdrawn_at": _now()},
        )
        return Listing.model_validate(rows[0]) if rows else await self.get_listing(user, listing_id)

    async def clear_listing_image(self, user, listing_id):
        rows = await self._rest(
            "PATCH",
            "listings",
            user,
            {"id": f"eq.{listing_id}", "status": "eq.withdrawn"},
            {"image_path": None},
        )
        if not rows:
            raise ApiError("not_found")
        return Listing.model_validate(rows[0])

    async def add_preview(self, user, jpeg):
        # A random name: it reveals nothing about the artist or the original path.
        path = f"{uuid.uuid4()}.jpg"
        await self._send(
            "POST",
            f"/storage/v1/object/{PREVIEW_BUCKET}/{path}",
            content=jpeg,
            headers={"Content-Type": "image/jpeg", "Cache-Control": f"max-age={PREVIEW_CACHE_S}"},
        )
        return path

    async def delete_preview(self, user, path):
        # Deleting a missing file succeeds, so a second attempt is safe.
        await self._send(
            "DELETE", f"/storage/v1/object/{PREVIEW_BUCKET}", json={"prefixes": [path]}
        )

    async def get_cached_search(self, user, key):
        rows = await self._rest(
            "GET",
            "search_cache",
            None,
            {"cache_key": f"eq.{key}", "expires_at": f"gt.{_now()}", "select": "*"},
        )
        return CachedSearch.model_validate(rows[0]) if rows else None

    async def cache_search(self, user, key, results):
        await self._rest("DELETE", "search_cache", None, {"expires_at": f"lt.{_now()}"})
        await self._rest(
            "POST",
            "search_cache",
            None,
            {"on_conflict": "cache_key"},
            {"cache_key": key, "results": results},
            prefer="return=minimal,resolution=ignore-duplicates",
        )
