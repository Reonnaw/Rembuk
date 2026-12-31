from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

AgentId = Literal["lumi", "rana", "nara", "kavi"]
AGENT_ORDER: tuple[AgentId, ...] = ("lumi", "rana", "nara", "kavi")

Objective = Literal[
    "artwork_evaluation", "creative_development", "market_analysis", "prepare_for_selling"
]
ProductType = Literal["digital_download", "print", "sticker", "merchandise", "commission"]
ToolName = Literal["read_image", "web_search", "price_calculator", "propose_listing"]

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
MessageBody = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)
]
Sha256 = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{64}$")]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _not_zero(amount: str) -> str:
    if not amount.strip("0."):
        raise ValueError("must be more than zero")
    return amount


Amount = Annotated[str, Field(pattern=r"^[0-9]{1,12}(\.[0-9]{1,2})?$"), AfterValidator(_not_zero)]


class Money(Strict):
    """Decimal string, so no amount is ever rounded by a float."""

    amount: Amount
    currency: str = Field(pattern=r"^[A-Z]{3}$")

    def __str__(self) -> str:
        return f"{self.currency} {self.amount}"


class RetrievedNote(Strict):
    kind: Literal["retrieved"] = "retrieved"
    text: Text
    source_title: str
    source_url: str = Field(pattern=r"^https?://")
    retrieved_at: str


class HypothesisNote(Strict):
    kind: Literal["hypothesis"] = "hypothesis"
    text: Text


MarketNote = Annotated[RetrievedNote | HypothesisNote, Field(discriminator="kind")]
