from app.agents.base import AgentContext
from app.llm.base import LLM
from app.models.agents import RanaResult


class Rana:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> RanaResult:
        # TODO(2c): write the prompt and call self._llm.structured("rana", ..., RanaOutput).
        # - Input: context.results["lumi"], the intention, the desired outcome and the last note.
        # - Never send the image.
        raise NotImplementedError("Rana.run")
