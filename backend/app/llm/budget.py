"""Token budgets per step, and an estimate of how long a session takes under Groq's free limits.

Each budget is a hard cap: `input_tokens` limits what a step may put in its prompt and
`output_tokens` is sent as the completion limit. The numbers are caps chosen before the prompts
exist, so measure them again once the prompts are written.
"""

from dataclasses import dataclass

TOKENS_PER_MINUTE = 8_000  # per model, free plan
WINDOW_S = 60.0

# Deliberately slower than the published speeds (500 and 450 tokens per second).
TOKENS_PER_SECOND = 200
CALL_OVERHEAD_S = 1.5
SEARCH_S = 3.0
IMAGE_S = 3.0

QWEN = "qwen/qwen3.8-27b"
GPT_OSS = "openai/gpt-oss-120b"


@dataclass(frozen=True)
class StepBudget:
    input_tokens: int
    output_tokens: int
    image_tokens: int = 0

    @property
    def total(self) -> int:
        return self.input_tokens + self.image_tokens + self.output_tokens


BUDGETS: dict[str, StepBudget] = {
    "orchestrator": StepBudget(900, 450),
    "lumi": StepBudget(600, 800, image_tokens=2_048),
    "rana": StepBudget(1_400, 900),
    "nara_terms": StepBudget(350, 150),
    "nara": StepBudget(2_400, 900),
    "kavi": StepBudget(2_400, 1_200),
}

DEFAULT_MODELS: dict[str, str] = {
    "orchestrator": QWEN,
    "lumi": QWEN,
    "rana": QWEN,
    "nara_terms": GPT_OSS,
    "nara": GPT_OSS,
    "kavi": GPT_OSS,
}


def session_steps(search_retries: int = 0) -> list[str]:
    """LLM calls of a full session, in order."""
    return ["orchestrator", "lumi", "rana", *["nara_terms"] * search_retries, "nara", "kavi"]


def simulate(
    steps: list[str],
    models: dict[str, str] | None = None,
    budgets: dict[str, StepBudget] | None = None,
    used: list[tuple[float, str, int]] | None = None,
    start: float = 0.0,
) -> tuple[float, float, list[tuple[float, str, int]]]:
    """Returns (duration, time spent waiting for quota, usage log).

    Assumes the strictest reading of the limit: the whole budget counts from the moment of the
    call, in a rolling 60 second window per model.
    """
    models = models or DEFAULT_MODELS
    budgets = budgets or BUDGETS
    log = list(used or [])
    now, waited, searched = start, 0.0, False
    for step in steps:
        budget, model = budgets[step], models[step]
        if step == "lumi":
            now += IMAGE_S
        if step in ("nara_terms", "nara") and not searched:
            now, searched = now + SEARCH_S, True
        while True:
            active = [(t, n) for t, m, n in log if m == model and t + WINDOW_S > now]
            if sum(n for _, n in active) + budget.total <= TOKENS_PER_MINUTE:
                break
            free_at = min(t for t, _ in active) + WINDOW_S
            waited, now = waited + free_at - now, free_at
        log.append((now, model, budget.total))
        now += CALL_OVERHEAD_S + budget.output_tokens / TOKENS_PER_SECOND
        if step == "nara_terms":
            now += SEARCH_S
    return now - start, waited, log
