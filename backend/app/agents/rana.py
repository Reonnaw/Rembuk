import json

from app.agents.base import AgentContext
from app.llm.base import LLM, Prompt
from app.models.agents import LumiResult, RanaOutput, RanaResult
from app.prompts import RANA, instructions

# What Rana needs from Lumi. Keywords and the image hash are left out to save tokens.
FROM_LUMI = {
    "message",
    "summary",
    "subjects",
    "medium_guess",
    "style",
    "composition",
    "palette",
    "visible_text",
    "strengths",
    "weaknesses",
    "uncertainties",
}


class Rana:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> RanaResult:
        prompt = Prompt(
            instructions=instructions(RANA, context.session.language),
            data=self._data(context),
        )
        return await self._llm.structured("rana", prompt, RanaOutput)

    def _data(self, context: AgentContext) -> str:
        """The artist's words come first, in case the text is shortened."""
        discussion = context.session.discussion
        note = context.session.request.open_request
        lumi, before = context.results.get("lumi"), context.results.get("rana")
        lines = [
            f"Pertanyaan seniman yang harus dijawab: {note.body}" if note else "",
            f"Tugas: {context.step.task}",
            f"Niat seniman: {discussion.intention}",
            f"Hasil yang diinginkan: {discussion.desired_outcome}",
            f"Jawabanmu sebelumnya: {before.message}" if isinstance(before, RanaOutput) else "",
        ]
        if isinstance(lumi, LumiResult):
            seen = lumi.model_dump(include=FROM_LUMI)
            lines.append(f"Hasil Lumi: {json.dumps(seen, ensure_ascii=False)}")
        return "\n".join(line for line in lines if line)
