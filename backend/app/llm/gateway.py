import asyncio
import logging
import math
import time
from collections import defaultdict
from collections.abc import Awaitable, Callable
from dataclasses import replace

from pydantic import ValidationError

from app.config import Settings
from app.errors import ApiError
from app.llm.base import (
    LLMProvider,
    LLMReply,
    Output,
    Prompt,
    ProviderUnavailable,
    RateLimited,
)
from app.llm.budget import BUDGETS, TOKENS_PER_MINUTE, WINDOW_S, StepBudget

log = logging.getLogger(__name__)

SHORT_WAIT_S = 10.0  # Up to here, waiting for the preferred model beats switching.
MAX_WAIT_S = 60.0  # In total, per call.
TRIES_PER_MODEL = 2
CHARS_PER_TOKEN = 3  # Careful estimate for Indonesian and English.
CUT = "\n[...]"


def shorten(prompt: Prompt, budget: StepBudget) -> Prompt:
    """Cuts `data`, never our own instructions."""
    room = max(300, budget.input_tokens * CHARS_PER_TOKEN - len(prompt.instructions))
    if len(prompt.data) <= room:
        return prompt
    return replace(prompt, data=prompt.data[: room - len(CUT)] + CUT)


def with_correction(prompt: Prompt, problem: str) -> Prompt:
    note = f"Your previous reply was rejected: {problem}. Reply again and fix this."
    return replace(prompt, instructions=f"{prompt.instructions}\n\n{note}")


def describe(error: ValidationError) -> str:
    """Names the wrong fields without repeating what the model wrote."""
    problems = error.errors(include_input=False, include_url=False, include_context=False)
    return "; ".join(f"{'.'.join(map(str, p['loc'])) or 'reply'}: {p['msg']}" for p in problems[:5])


class LLMGateway:
    """Quota, retries, fallback and validation for every LLM call."""

    def __init__(
        self,
        settings: Settings,
        provider: LLMProvider,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ):
        self._settings = settings
        self._provider = provider
        self._clock = clock
        self._sleep = sleep
        # Per model: [time, tokens] of each call in the last minute.
        self._used: dict[str, list[list[float]]] = defaultdict(list)
        self._blocked_until: dict[str, float] = {}

    async def structured(self, step: str, prompt: Prompt, output: type[Output]) -> Output:
        budget = BUDGETS[step]
        first = shorten(prompt, budget)
        attempt = first
        for _ in range(2):
            reply = await self._call(step, attempt, output.model_json_schema(), budget)
            if reply.complete:
                try:
                    return output.model_validate_json(reply.text)
                except ValidationError as error:
                    problem = describe(error)
            else:
                problem = "it was cut off or was not valid JSON, so write less"
            log.warning("llm step=%s code=invalid_output", step)
            attempt = with_correction(first, problem)
        raise ApiError("invalid_output")

    async def _call(
        self, step: str, prompt: Prompt, schema: dict, budget: StepBudget
    ) -> LLMReply:
        agent = step.split("_")[0]
        preferred = self._settings.model_for(agent)
        fallback = self._settings.fallback_for(agent)
        tries = {model: TRIES_PER_MODEL for model in (preferred, fallback) if model}
        waited = 0.0

        while tries:
            waits = {model: self._wait_for(model, budget.total) for model in tries}
            model = (
                preferred
                if waits.get(preferred, math.inf) <= SHORT_WAIT_S
                else min(waits, key=waits.__getitem__)
            )
            if waits[model] > 0:
                if waited + waits[model] > MAX_WAIT_S:
                    raise self._failed(agent, waits[model])
                await self._sleep(waits[model])
                waited += waits[model]
                continue  # Another session may have used the room meanwhile.

            started = self._clock()
            entry = [started, budget.total]  # Reserved until the real number is known.
            self._used[model].append(entry)
            code = "ok"
            try:
                reply = await self._provider.complete(model, prompt, schema, budget.output_tokens)
                entry[1] = reply.input_tokens + reply.output_tokens or budget.total
                return reply
            except RateLimited as error:
                code = "rate_limited"
                entry[1] = 0
                pause = SHORT_WAIT_S if error.retry_after_s is None else error.retry_after_s
                self._blocked_until[model] = self._clock() + pause
            except ProviderUnavailable as error:
                code = f"unavailable ({error})"
                entry[1] = 0
            except BaseException:
                code = "stopped"
                raise
            finally:
                log.info(
                    "llm step=%s model=%s tokens=%s seconds=%.1f code=%s",
                    step, model, int(entry[1]), self._clock() - started, code,
                )
            tries[model] -= 1
            if not tries[model]:
                del tries[model]
        raise self._failed(agent)

    def _wait_for(self, model: str, tokens: int) -> float:
        """Seconds until this model has room for the call. Zero means now."""
        now = self._clock()
        blocked = max(0.0, self._blocked_until.get(model, 0.0) - now)
        used = self._used[model]
        used[:] = [entry for entry in used if entry[1] and entry[0] + WINDOW_S > now]
        excess = sum(entry[1] for entry in used) + tokens - TOKENS_PER_MINUTE
        for start, amount in used:
            if excess <= 0:
                break
            excess -= amount
            blocked = max(blocked, start + WINDOW_S - now)
        return blocked

    def _failed(self, agent: str, wait: float | None = None) -> ApiError:
        code = "image_unavailable" if agent == "lumi" else "llm_unavailable"
        return ApiError(code, retry_after_s=math.ceil(wait) if wait else None)
