import hashlib
import json
import unicodedata
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, Field

from app.i18n import Language
from app.models.agents import PriceRange
from app.models.common import Money, ProductType, Sha256, Strict


def _clean(value: str) -> str:
    """One spelling per text, so equal content always gives an equal hash."""
    value = unicodedata.normalize("NFC", value.replace("\x00", "")).strip()
    if not value:
        raise ValueError("must not be empty")
    return value


Title = Annotated[str, Field(max_length=200), AfterValidator(_clean)]
Description = Annotated[str, Field(max_length=4000), AfterValidator(_clean)]
Tag = Annotated[str, Field(max_length=40), AfterValidator(_clean)]
License = Annotated[str, Field(max_length=1000), AfterValidator(_clean)]
ArtistName = Annotated[str, Field(max_length=120), AfterValidator(_clean)]


class ListingPayload(Strict):
    """Everything the public page shows. The artist approves exactly this."""

    artwork_id: str
    image_sha256: Sha256
    language: Language
    artist_name: ArtistName
    title: Title
    description: Description
    tags: list[Tag] = Field(max_length=20)
    product_type: ProductType
    license: License
    price: Money | None
    # True when the text came from mock agents. The artist cannot change it.
    is_mock: bool


def payload_hash(payload: ListingPayload) -> str:
    """SHA-256 of the canonical JSON: sorted keys, UTF-8, no spaces, no floats."""
    data = json.dumps(
        payload.model_dump(mode="json"), sort_keys=True, ensure_ascii=False, separators=(",", ":")
    )
    return hashlib.sha256(data.encode()).hexdigest()


ProposalStatus = Literal["proposed", "approved", "published", "rejected", "superseded"]


class ActionProposal(BaseModel):
    """What clients see. Columns that are not listed here stay in the database."""

    id: str
    action: Literal["publish_listing"] = "publish_listing"
    status: ProposalStatus
    payload: ListingPayload
    payload_hash: Sha256
    price_range: PriceRange | None = None
    expires_at: datetime


class ProposalRow(ActionProposal):
    discussion_id: str
    artwork_id: str
    request_key: str


class NewProposal(BaseModel):
    discussion_id: str
    artwork_id: str
    request_key: str
    origin: Literal["agent", "artist"]
    payload: ListingPayload
    price_range: PriceRange | None = None


class ProposalEdit(Strict):
    """Fields the artist may change. Anything left out keeps its value."""

    artist_name: ArtistName | None = None
    title: Title | None = None
    description: Description | None = None
    tags: list[Tag] | None = Field(default=None, max_length=20)
    product_type: ProductType | None = None
    license: License | None = None
    price: Money | None = None

    def apply(self, payload: ListingPayload) -> ListingPayload:
        changes: dict[str, Any] = {k: v for k, v in self.model_dump().items() if v is not None}
        return ListingPayload.model_validate({**payload.model_dump(), **changes})


class Approval(Strict):
    payload_hash: Sha256


class PublishRequest(Strict):
    proposal_id: str
    payload_hash: Sha256


class Listing(BaseModel):
    id: str
    status: Literal["published", "withdrawn"]
    payload: ListingPayload
    payload_hash: Sha256
    # Path of the public copy inside the listing-images bucket. Null in demo mode.
    image_path: str | None = None
    published_at: datetime
    withdrawn_at: datetime | None = None
