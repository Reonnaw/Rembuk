from app.agents.base import SessionContext
from app.llm.base import LLM
from app.models.agents import PlanOutput
from app.models.common import Strict


class Orchestrator:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def plan(self, session: SessionContext, results: dict[str, Strict]) -> PlanOutput:
        # TODO(2a): write the prompt and call self._llm.structured("orchestrator", ..., PlanOutput).
        # - Input: objective, intention, desired outcome, last note, and which results exist.
        # - product_type only when the artist said it, with their exact words in product_type_quote.
        # - app/planning.py already checks the plan, the quote, the tools and the order.
        # - When the output stays invalid, return the standard plan from app.planning.standard_plan.
        raise NotImplementedError("Orchestrator.plan")
