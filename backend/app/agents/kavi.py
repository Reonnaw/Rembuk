from app.agents.base import AgentContext
from app.llm.base import LLM
from app.models.agents import KaviResult


class Kavi:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> KaviResult:
        # TODO(4): write the prompt and call self._llm.structured("kavi", ..., KaviOutput).
        # - Input: summaries of the other results, context.product_type and the price range.
        # - listing_draft only for prepare_for_selling, or when the artist asks for a listing.
        # - Reject output that contains an amount of money. Only the artist sets the price.
        # - Do not create the proposal here. app/runner.py does that from the result.
        raise NotImplementedError("Kavi.run")
