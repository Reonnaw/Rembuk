"""Rules a plan must follow, whoever wrote it."""

from app.agents.base import ALLOWED_TOOLS, SessionContext
from app.i18n import t
from app.models.agents import PlanOutput, PlanResult, PlanStep
from app.models.common import AGENT_ORDER, AgentId, Strict

# Same choice as OBJECTIVES in lib/domain/agents.ts.
STANDARD: dict[str, tuple[AgentId, ...]] = {
    "artwork_evaluation": ("lumi", "rana"),
    "creative_development": ("lumi", "rana", "kavi"),
    "market_analysis": ("lumi", "nara", "kavi"),
    "prepare_for_selling": ("lumi", "rana", "nara", "kavi"),
}

SELLING = ("market_analysis", "prepare_for_selling")

# Who reads whose result. Only agents that are also in the plan count.
READS: dict[AgentId, tuple[AgentId, ...]] = {
    "lumi": (),
    "rana": ("lumi",),
    "nara": ("lumi",),
    "kavi": ("lumi", "rana", "nara"),
}


def standard_plan(session: SessionContext, results: dict[str, Strict]) -> PlanOutput:
    """The plan used when the Orchestrator has none. It never guesses a product type."""
    note = session.request.open_request
    if note and note.requested_agents:
        agents = tuple(note.requested_agents)
    elif note:
        agents = tuple(session.discussion.agents) or STANDARD[session.discussion.objective]
    else:
        agents = STANDARD[session.discussion.objective]
    objective = session.discussion.objective.replace("_", " ")
    texts = {
        "id": ("Rencana standar untuk tujuan ini.", "Jawab sesuai tujuan diskusi."),
        "en": (f"Standard plan for {objective}.", "Answer for the goal of this discussion."),
    }
    reason, task = texts[session.language]
    return PlanOutput(
        reason=reason,
        steps=[PlanStep(id=a, agent=a, task=task, tools=[], depends_on=[]) for a in agents],
        product_type=None,
        product_type_quote=None,
    )


def _said(quote: str | None, text: str) -> bool:
    quote = " ".join((quote or "").lower().split())
    return bool(quote) and quote in " ".join(text.lower().split())


def finish_plan(
    plan: PlanOutput,
    session: SessionContext,
    results: dict[str, Strict],
    previous: PlanResult | None,
) -> PlanResult:
    """Fixes order, tools and dependencies, and holds back agents that need a product type."""
    note = session.request.open_request
    tasks: dict[AgentId, str] = {step.agent: step.task for step in reversed(plan.steps)}
    asked = set(note.requested_agents) if note else set()
    chosen: set[AgentId] = set(asked) if asked else set(tasks)

    product_type = previous.product_type if previous else None
    if plan.product_type and _said(plan.product_type_quote, session.request.artist_text):
        product_type = plan.product_type

    waiting = set(previous.deferred) if previous else set()
    if product_type and not asked:
        chosen |= waiting
    waiting -= chosen

    ask = False
    if product_type is None:
        held = chosen & ({"nara", "kavi"} if session.discussion.objective in SELLING else {"nara"})
        chosen -= held
        waiting |= held
        ask = bool(held)

    if chosen - {"lumi"} and "lumi" not in results:
        chosen.add("lumi")

    order: list[AgentId] = [agent for agent in AGENT_ORDER if agent in chosen]
    fallback_task = standard_plan(session, results).steps
    task = fallback_task[0].task if fallback_task else plan.reason
    reason = plan.reason
    if ask:
        reason = f"{reason} {t('waiting_for_product_type', session.language)}"
    return PlanResult(
        reason=reason,
        steps=[
            PlanStep(
                id=agent,
                agent=agent,
                task=tasks.get(agent, task),
                tools=list(ALLOWED_TOOLS[agent]),
                depends_on=[a for a in READS[agent] if a in chosen],
            )
            for agent in order
        ],
        product_type=product_type,
        deferred=[agent for agent in AGENT_ORDER if agent in waiting],
        ask_product_type=ask,
    )
