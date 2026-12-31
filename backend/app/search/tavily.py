import logging
from datetime import UTC, datetime

import httpx

from app.config import Settings
from app.i18n import Language
from app.search.base import SearchHit, SearchUnavailable

log = logging.getLogger(__name__)

URL = "https://api.tavily.com/search"
MAX_TEXT = 12_000
# Templates, stock images and social media: no artwork for sale with a price.
EXCLUDED = [
    "canva.com",
    "freepik.com",
    "shutterstock.com",
    "istockphoto.com",
    "pinterest.com",
    "facebook.com",
    "instagram.com",
    "tiktok.com",
    "youtube.com",
    "wikipedia.org",
]


class TavilyProvider:
    def __init__(self, settings: Settings, http: httpx.AsyncClient):
        self._settings = settings
        self._http = http

    async def search(self, query: str, language: Language, max_results: int) -> list[SearchHit]:
        body = {
            "query": query,
            "search_depth": "basic",
            "max_results": max_results,
            "include_raw_content": "markdown",
            "exclude_domains": EXCLUDED,
        }
        if language == "id":
            body["country"] = "indonesia"
        key = self._settings.tavily_api_key.get_secret_value()
        try:
            response = await self._http.post(
                URL, json=body, headers={"Authorization": f"Bearer {key}"}, timeout=30
            )
        except httpx.TransportError as error:
            raise SearchUnavailable(type(error).__name__) from None
        if response.status_code != 200:
            # 429 is the rate limit. 432 and 433 mean the credits are used up.
            log.warning("tavily status=%s", response.status_code)
            raise SearchUnavailable(str(response.status_code))
        now = datetime.now(UTC).isoformat()
        try:
            return [
                SearchHit(
                    title=str(hit.get("title") or hit["url"]),
                    url=str(hit["url"]),
                    snippet=str(hit.get("content") or ""),
                    retrieved_at=now,
                    text=str(hit.get("raw_content") or "")[:MAX_TEXT],
                )
                for hit in response.json()["results"]
            ]
        except (ValueError, KeyError, TypeError, AttributeError):
            raise SearchUnavailable("unreadable reply") from None
