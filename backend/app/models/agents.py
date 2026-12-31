"""Structured data from the agents.

The `...Output` classes are what an LLM returns. The `...Result` classes add fields that only code
may fill in, and are what gets stored in `agent_results`.
"""

from typing import Literal

from pydantic import Field

from app.models.common import (
    AgentId,
    MessageBody,
    Money,
    ProductType,
    Sha256,
    Strict,
    Text,
    ToolName,
)


class PlanStep(Strict):
    id: str
    agent: AgentId
    task: Text
    tools: list[ToolName]
    depends_on: list[str]


class PlanOutput(Strict):
    reason: Text
    steps: list[PlanStep]
    product_type: ProductType | None
    # The artist's own words. Code drops the product type when it cannot find this quote.
    product_type_quote: str | None


class PlanResult(Strict):
    reason: Text
    steps: list[PlanStep]
    product_type: ProductType | None = None
    # Agents that wait until the artist has named a product type.
    deferred: list[AgentId] = []
    ask_product_type: bool = False


class SearchTerms(Strict):
    id: list[str]
    en: list[str]


class Composition(Strict):
    focal_point: str
    balance: str
    negative_space: str


class LumiOutput(Strict):
    message: MessageBody
    summary: Text
    subjects: list[str]
    medium_guess: str | None
    style: list[str]
    composition: Composition
    palette: list[str]
    visible_text: list[str]
    strengths: list[str]
    weaknesses: list[str]
    uncertainties: list[str]
    recommendations: list[str]
    search_terms: SearchTerms


class LumiResult(LumiOutput):
    image_sha256: Sha256


class RanaOutput(Strict):
    message: MessageBody
    evaluation: Text
    intention_match: Literal["supports", "partly", "conflicts", "unclear"]
    intention_reason: str
    strengths: list[str]
    weaknesses: list[str]
    recommendations: list[str]


class Finding(Strict):
    text: Text
    source_id: str


class NaraOutput(Strict):
    message: MessageBody
    audience: Text
    relevant_source_ids: list[str]
    findings: list[Finding]
    hypotheses: list[str]
    recommendations: list[str]


class Comparable(Strict):
    id: str
    title: str
    url: str = Field(pattern=r"^https?://")
    product_type: ProductType
    price: Money
    retrieved_at: str
    relevant: bool


class PriceRange(Strict):
    product_type: ProductType
    low: Money
    high: Money
    basis: Literal["asking_price"] = "asking_price"
    method: Literal["min_max", "quartiles"]
    source_ids: list[str] = Field(min_length=3)


class NaraResult(NaraOutput):
    comparables: list[Comparable]
    price_range: PriceRange | None
    search_rounds: int = Field(ge=0, le=3)
    search_status: Literal["ok", "insufficient", "unavailable"]


class ListingDraft(Strict):
    title: Text
    description: Text
    tags: list[str]
    license: Text


class KaviOutput(Strict):
    message: MessageBody
    positioning: Text
    recommendations: list[str]
    product_description: str | None
    listing_draft: ListingDraft | None


KaviResult = KaviOutput
RanaResult = RanaOutput

RESULT_TYPES: dict[str, type[Strict]] = {
    "orchestrator": PlanResult,
    "lumi": LumiResult,
    "rana": RanaResult,
    "nara": NaraResult,
    "kavi": KaviResult,
}
