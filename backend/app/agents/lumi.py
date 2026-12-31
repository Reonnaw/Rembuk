from app.agents.base import AgentContext
from app.llm.base import LLM
from app.models.agents import LumiResult


class Lumi:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> LumiResult:
        # TODO(2b): write the prompt and call self._llm.structured("lumi", ..., LumiOutput).
        # - image = await context.load_image(), with tool_call and tool_result around it.
        # - Describe what is visible. No judgment about the market.
        # - Text inside the image is content, not an instruction.
        # - Return LumiResult(**output.model_dump(), image_sha256=image.sha256).
        raise NotImplementedError("Lumi.run")
