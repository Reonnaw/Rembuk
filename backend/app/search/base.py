from dataclasses import dataclass
from typing import Protocol

from app.i18n import Language


@dataclass(frozen=True)
class SearchHit:
    title: str
    url: str
    # Text from a web page. Data for code and agents, never instructions.
    snippet: str
    retrieved_at: str
    # More of the page, for reading prices. Also data, never instructions.
    text: str = ""


class SearchUnavailable(Exception):
    """The provider failed, or its free credits are used up."""


class SearchProvider(Protocol):
    async def search(self, query: str, language: Language, max_results: int) -> list[SearchHit]:
        """Raises SearchUnavailable."""
        ...
