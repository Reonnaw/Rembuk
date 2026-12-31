from dataclasses import dataclass, field
from typing import Protocol, TypeVar

from pydantic import BaseModel

Output = TypeVar("Output", bound=BaseModel)


@dataclass(frozen=True)
class Prompt:
    """`instructions` are ours. `data` is content from artists, images or web pages."""

    instructions: str
    data: str
    image: bytes | None = field(default=None, repr=False)


@dataclass(frozen=True)
class LLMReply:
    text: str
    input_tokens: int
    output_tokens: int
    # False when the reply was cut off at the output limit. Treat that as invalid.
    complete: bool


class RateLimited(Exception):
    def __init__(self, retry_after_s: float | None):
        super().__init__("rate limited")
        self.retry_after_s = retry_after_s


class ProviderUnavailable(Exception):
    """Timeout, connection error or 5xx."""


class LLMProvider(Protocol):
    async def complete(
        self, model: str, prompt: Prompt, schema: dict, max_output_tokens: int
    ) -> LLMReply:
        """Raises RateLimited or ProviderUnavailable."""
        ...


class LLM(Protocol):
    """What agents use. They name a step, never a model."""

    async def structured(self, step: str, prompt: Prompt, output: type[Output]) -> Output:
        """Raises ApiError with llm_unavailable, invalid_output or image_unavailable."""
        ...
