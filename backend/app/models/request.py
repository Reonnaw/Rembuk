from typing import Any, Literal

from pydantic import BaseModel

from app.i18n import Language
from app.models.common import AgentId, Objective

# The website sends every column of each row. Columns that are not listed here are ignored.


class Artwork(BaseModel):
    id: str
    title: str | None = None
    description: str | None = None
    image_path: str = ""
    mime_type: str
    width: int
    height: int


class Discussion(BaseModel):
    id: str
    artwork_id: str = ""
    objective: Objective
    intention: str
    desired_outcome: str
    agents: list[AgentId] = []
    language: Language | None = None


class Message(BaseModel):
    id: str | None = None
    author: Literal["artist", "orchestrator", "lumi", "rana", "nara", "kavi"]
    body: str
    requested_agents: list[AgentId] = []
    market_notes: list[dict[str, Any]] = []


class DiscussionRequest(BaseModel):
    artwork: Artwork
    discussion: Discussion
    messages: list[Message] = []
    image_url: str
    language: Language | None = None

    @property
    def last_artist_index(self) -> int | None:
        return next(
            (
                i
                for i in range(len(self.messages) - 1, -1, -1)
                if self.messages[i].author == "artist"
            ),
            None,
        )

    @property
    def open_request(self) -> Message | None:
        index = self.last_artist_index
        return None if index is None else self.messages[index]

    @property
    def request_key(self) -> str:
        """Identifies the open request, so a continued run finds the results it already has."""
        index = self.last_artist_index
        if index is None:
            return "first_round"
        return self.messages[index].id or f"message-{index}"

    @property
    def answered_by(self) -> set[str]:
        index = self.last_artist_index
        return {m.author for m in self.messages[0 if index is None else index + 1 :]}

    @property
    def artist_text(self) -> str:
        """Everything the artist wrote. Used to check that a product type was really stated."""
        return "\n".join(
            [
                self.artwork.title or "",
                self.artwork.description or "",
                self.discussion.intention,
                self.discussion.desired_outcome,
                *(m.body for m in self.messages if m.author == "artist"),
            ]
        )
