from uuid import uuid4

from app.agents.base import AgentContext
from app.errors import ApiError
from app.images import LoadedImage
from app.llm.base import LLM, Prompt
from app.models.agents import LumiOutput, LumiResult
from app.models.events import ToolCallEvent, ToolResultEvent
from app.prompts import LUMI, instructions


class Lumi:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> LumiResult:
        image = await self._read_image(context)
        prompt = Prompt(
            instructions=instructions(LUMI, context.session.language),
            data=self._data(context),
            image=image.data,
        )
        output = await self._llm.structured("lumi", prompt, LumiOutput)
        return LumiResult(**output.model_dump(), image_sha256=image.sha256)

    def _data(self, context: AgentContext) -> str:
        """What the artist wrote. The newest note comes first, in case the text is shortened."""
        session = context.session
        note = session.request.open_request
        before = context.results.get("lumi")
        lines = [
            f"Pertanyaan seniman yang harus dijawab: {note.body}" if note else "",
            f"Tugas: {context.step.task}",
            f"Judul: {session.artwork.title or 'tanpa judul'}",
            f"Ukuran: {session.artwork.width} x {session.artwork.height} px",
            f"Deskripsi: {session.artwork.description}" if session.artwork.description else "",
            f"Analisismu sebelumnya: {before.message}" if isinstance(before, LumiResult) else "",
        ]
        return "\n".join(line for line in lines if line)

    async def _read_image(self, context: AgentContext) -> LoadedImage:
        """Loads the image and shows it as a tool in the discussion room."""
        call_id = uuid4().hex
        artwork = context.session.artwork
        indonesian = context.session.language == "id"
        await context.emit(
            ToolCallEvent(
                call_id=call_id,
                step_id=context.step.id,
                agent="lumi",
                tool="read_image",
                input={"width": artwork.width, "height": artwork.height},
            )
        )
        status, summary = "ok", "Gambar terbaca." if indonesian else "The image was read."
        try:
            return await context.load_image()
        except ApiError:
            status = "error"
            summary = "Gambar tidak bisa dibaca." if indonesian else "The image could not be read."
            raise
        finally:
            await context.emit(
                ToolResultEvent(
                    call_id=call_id, agent="lumi", tool="read_image", status=status, summary=summary
                )
            )
