from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.auth import AuthedUser
from app.i18n import Language
from app.images import LoadedImage
from app.models.agents import PlanOutput, PlanStep
from app.models.common import AgentId, ProductType, Strict, ToolName
from app.models.events import Event
from app.models.request import Artwork, Discussion, DiscussionRequest

ALLOWED_TOOLS: dict[AgentId, tuple[ToolName, ...]] = {
    "lumi": ("read_image",),
    "rana": (),
    "nara": ("web_search", "price_calculator"),
    "kavi": ("propose_listing",),
}


@dataclass(frozen=True)
class SessionContext:
    user: AuthedUser
    request: DiscussionRequest
    discussion: Discussion
    artwork: Artwork
    artist_name: str
    language: Language


@dataclass(frozen=True)
class AgentContext:
    session: SessionContext
    step: PlanStep
    product_type: ProductType | None
    # Newest result of each agent so far, by agent id. See app/models/agents.py for the types.
    results: dict[str, Strict]
    # Only Lumi may call this.
    load_image: Callable[[], Awaitable[LoadedImage]] = field(repr=False)
    # Send tool_call and tool_result events with this.
    emit: Callable[[Event], Awaitable[None]] = field(repr=False)


class Planner(Protocol):
    model: str

    async def plan(self, session: SessionContext, results: dict[str, Strict]) -> PlanOutput: ...


class Agent(Protocol):
    model: str

    async def run(self, context: AgentContext) -> Any:
        """Returns the agent's `...Result` from app/models/agents.py, or raises ApiError."""
        ...


@dataclass(frozen=True)
class Team:
    planner: Planner
    agents: dict[AgentId, Agent]
