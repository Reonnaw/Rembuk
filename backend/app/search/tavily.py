import httpx

from app.config import Settings
from app.i18n import Language
from app.search.base import SearchHit


class TavilyProvider:
    def __init__(self, settings: Settings, http: httpx.AsyncClient):
        self._settings = settings
        self._http = http

    async def search(self, query: str, language: Language, max_results: int) -> list[SearchHit]:
        # TODO(3a): POST https://api.tavily.com/search with search_depth "basic" (1 credit).
        # Send the key in the Authorization header. 429, 432, 433 and 5xx -> SearchUnavailable.
        raise NotImplementedError("TavilyProvider.search")
