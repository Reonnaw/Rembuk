from app.config import Settings
from app.llm.base import LLMProvider, Output, Prompt


class LLMGateway:
    """Quota, retries, fallback and validation for every LLM call."""

    def __init__(self, settings: Settings, provider: LLMProvider):
        self._settings = settings
        self._provider = provider

    async def structured(self, step: str, prompt: Prompt, output: type[Output]) -> Output:
        # TODO(1b): follow docs/ai-architecture.md, section 7.
        # - Take limits from app.llm.budget.BUDGETS[step]. Shorten `data` to fit.
        # - Model: settings.model_for(agent). Fallback: settings.fallback_for(agent), None for Lumi.
        #   The step "nara_terms" belongs to the agent "nara".
        # - Keep a 60 second usage window per model, and update it from x-ratelimit-* headers.
        # - On 429, respect Retry-After. Up to 10 s: wait and retry. Longer: use the other model if
        #   it has room, else wait for whichever frees up first, at most 60 s.
        # - Validate with `output`. Send the error back once, then raise ApiError("invalid_output").
        # - Both text models failed: ApiError("llm_unavailable").
        #   Lumi failed: ApiError("image_unavailable").
        # - Log step, model, token counts, duration and code. Never prompts or replies.
        raise NotImplementedError("LLMGateway.structured")
