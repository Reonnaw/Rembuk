"""NDJSON events. The first five types existed before; their old fields must not change."""

from typing import Annotated, Any, Literal

from pydantic import Field, TypeAdapter

from app.models.agents import PlanStep
from app.models.common import AgentId, MarketNote, MessageBody, Strict, ToolName
from app.models.proposals import ActionProposal


class PlanEvent(Strict):
    type: Literal["plan"] = "plan"
    agents: list[AgentId]
    reason: str
    steps: list[PlanStep]


class AgentStartedEvent(Strict):
    type: Literal["agent_started"] = "agent_started"
    agent: AgentId


class MessageEvent(Strict):
    type: Literal["message"] = "message"
    author: AgentId | Literal["orchestrator"]
    body: MessageBody
    market_notes: list[MarketNote] = []


class ErrorEvent(Strict):
    type: Literal["error"] = "error"
    detail: str
    code: str
    retryable: bool
    retry_after_s: int | None = None


class DoneEvent(Strict):
    type: Literal["done"] = "done"


class ToolCallEvent(Strict):
    type: Literal["tool_call"] = "tool_call"
    call_id: str
    step_id: str
    agent: AgentId
    tool: ToolName
    # Never put image_url or a key in here.
    input: dict[str, Any]


class ToolResultEvent(Strict):
    type: Literal["tool_result"] = "tool_result"
    call_id: str
    agent: AgentId
    tool: ToolName
    status: Literal["ok", "empty", "error"]
    summary: str
    result_count: int | None = None
    cached: bool = False


class ActionProposedEvent(Strict):
    type: Literal["action_proposed"] = "action_proposed"
    agent: Literal["kavi"] = "kavi"
    proposal: ActionProposal


Event = Annotated[
    PlanEvent
    | AgentStartedEvent
    | MessageEvent
    | ErrorEvent
    | DoneEvent
    | ToolCallEvent
    | ToolResultEvent
    | ActionProposedEvent,
    Field(discriminator="type"),
]
EVENT = TypeAdapter(Event)


def to_line(event: Event) -> str:
    return event.model_dump_json() + "\n"
