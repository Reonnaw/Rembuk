"""Reads the artist's own data with the artist's own token, so Row Level Security decides.

This is the real ownership check. `discussion.user_id` in a request body proves nothing, because
the client writes it.
"""

from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from app.auth import AuthedUser
from app.errors import ApiError
from app.i18n import DEFAULT_LANGUAGE, Language, as_language, t
from app.images import check_image, download, is_own_image_url, read_data_url
from app.models.request import Artwork, Discussion, DiscussionRequest


@dataclass(frozen=True)
class DiscussionAccess:
    discussion: Discussion
    artwork: Artwork
    artist_name: str
    language: Language


class UserData(Protocol):
    async def open_discussion(
        self, user: AuthedUser, request: DiscussionRequest
    ) -> DiscussionAccess: ...

    async def load_image(self, request: DiscussionRequest, artwork: Artwork) -> bytes: ...

    async def load_original(self, user: AuthedUser, artwork_id: str) -> bytes | None:
        """The stored file, or None in demo mode, where the server never holds it."""
        ...


class SupabaseUserData:
    def __init__(self, supabase_url: str, publishable_key: str, http: httpx.AsyncClient):
        self._url = supabase_url
        self._key = publishable_key
        self._http = http

    def _headers(self, user: AuthedUser) -> dict[str, str]:
        return {"apikey": self._key, "Authorization": f"Bearer {user.access_token}"}

    async def _row(self, user: AuthedUser, table: str, row_id: str) -> dict[str, Any]:
        try:
            response = await self._http.get(
                f"{self._url}/rest/v1/{table}",
                params={"id": f"eq.{row_id}", "select": "*"},
                headers=self._headers(user),
            )
        except httpx.HTTPError:
            raise ApiError("storage_unavailable") from None
        if response.status_code == 401:
            raise ApiError("unauthorized")
        if response.status_code >= 500 or response.status_code == 429:
            raise ApiError("storage_unavailable")
        rows = response.json() if response.is_success else []
        if not rows:
            raise ApiError("not_found")
        return rows[0]

    async def open_discussion(self, user, request):
        row = await self._row(user, "discussions", request.discussion.id)
        artwork = await self._row(user, "artworks", row["artwork_id"])
        profile = await self._row(user, "users", user.id)
        return DiscussionAccess(
            discussion=Discussion.model_validate(row),
            artwork=Artwork.model_validate(artwork),
            artist_name=profile["display_name"],
            # The stored language wins, so it cannot change halfway through a discussion.
            language=as_language(row.get("language")) or request.language or DEFAULT_LANGUAGE,
        )

    async def load_image(self, request, artwork):
        if not is_own_image_url(request.image_url, self._url, artwork.image_path):
            raise ApiError("image_unavailable")
        return check_image(await download(self._http, request.image_url)).data

    async def load_original(self, user, artwork_id):
        artwork = await self._row(user, "artworks", artwork_id)
        url = f"{self._url}/storage/v1/object/authenticated/artworks/{artwork['image_path']}"
        return check_image(await download(self._http, url, self._headers(user))).data


class DemoUserData:
    async def open_discussion(self, user, request):
        language = request.discussion.language or request.language or DEFAULT_LANGUAGE
        return DiscussionAccess(
            request.discussion, request.artwork, t("artist", language), language
        )

    async def load_image(self, request, artwork):
        return check_image(read_data_url(request.image_url)).data

    async def load_original(self, user, artwork_id):
        return None
