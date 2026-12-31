import logging

from app.agents.base import SessionContext
from app.errors import ApiError
from app.llm.base import LLM, Prompt
from app.models.agents import PlanOutput
from app.models.common import Strict
from app.planning import standard_plan
from app.prompts import ORCHESTRATOR, instructions

log = logging.getLogger(__name__)


class Orchestrator:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def plan(self, session: SessionContext, results: dict[str, Strict]) -> PlanOutput:
        """Only proposes. app/planning.py checks the order, the tools and the product type."""
        prompt = Prompt(
            instructions=instructions(ORCHESTRATOR, session.language),
            data=self._data(session, results),
        )
        try:
            plan = await self._llm.structured("orchestrator", prompt, PlanOutput)
        except ApiError as error:
            if error.code != "invalid_output":
                raise
            log.warning("orchestrator code=invalid_output, using the standard plan")
            return standard_plan(session, results)
        return plan if plan.steps else standard_plan(session, results)

    def _data(self, session: SessionContext, results: dict[str, Strict]) -> str:
        note = session.request.open_request
        done = ", ".join(agent for agent in results if agent != "orchestrator")
        lines = [
            f"Catatan terakhir seniman: {note.body}" if note else "Belum ada catatan seniman.",
            f"Tujuan: {session.discussion.objective}",
            f"Judul: {session.artwork.title or 'tanpa judul'}",
            f"Niat: {session.discussion.intention}",
            f"Hasil yang diinginkan: {session.discussion.desired_outcome}",
            f"Deskripsi: {session.artwork.description}" if session.artwork.description else "",
            f"Agen yang sudah punya hasil: {done or 'belum ada'}",
        ]
        return "\n".join(line for line in lines if line)
