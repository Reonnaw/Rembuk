import re

from app.agents.base import AgentContext
from app.errors import ApiError
from app.llm.base import LLM, Prompt
from app.models.agents import KaviOutput, KaviResult, LumiResult, NaraResult, RanaOutput
from app.pricing import mentions_money
from app.prompts import KAVI, instructions

ASKS_FOR_LISTING = re.compile(r"listing|terbit|publish|jual sekarang", re.IGNORECASE)


class Kavi:
    def __init__(self, model: str, llm: LLM):
        self.model = model
        self._llm = llm

    async def run(self, context: AgentContext) -> KaviResult:
        """Only writes a draft. app/runner.py turns it into a proposal for the artist."""
        listing = self._wants_listing(context)
        rules = instructions(KAVI, context.session.language)
        prompt = Prompt(rules, self._data(context, listing))
        output = await self._llm.structured("kavi", prompt, KaviOutput)

        problem = self._problem(output, listing)
        if problem:
            again = Prompt(f"{rules}\n\nJawaban sebelumnya ditolak: {problem}", prompt.data)
            output = await self._llm.structured("kavi", again, KaviOutput)
            if self._problem(output, listing):
                raise ApiError("invalid_output")
        return output if listing else output.model_copy(update={"listing_draft": None})

    def _wants_listing(self, context: AgentContext) -> bool:
        if context.product_type is None:
            return False
        note = context.session.request.open_request
        return context.session.discussion.objective == "prepare_for_selling" or bool(
            note and ASKS_FOR_LISTING.search(note.body)
        )

    def _problem(self, output: KaviOutput, listing: bool) -> str | None:
        if mentions_money(output.model_dump_json()):
            return "ada jumlah uang. Hapus semua angka harga, karena harga ditentukan seniman."
        if listing and output.listing_draft is None:
            return "listing_draft kosong, padahal diminta."
        return None

    def _data(self, context: AgentContext, listing: bool) -> str:
        """The artist's words come first, in case the text is shortened. No price is included."""
        session = context.session
        note = session.request.open_request
        lines = [
            f"Pertanyaan seniman yang harus dijawab: {note.body}" if note else "",
            f"Buat listing_draft: {'ya' if listing else 'tidak, isi null'}",
            f"Tugas: {context.step.task}",
            f"Judul karya: {session.artwork.title or 'tanpa judul'}",
            f"Deskripsi seniman: {session.artwork.description}" if session.artwork.description else "",
            f"Niat seniman: {session.discussion.intention}",
            f"Hasil yang diinginkan: {session.discussion.desired_outcome}",
            f"Jenis produk: {context.product_type or 'belum disebut'}",
        ]
        before = context.results.get("kavi")
        if isinstance(before, KaviOutput):
            lines.append(f"Jawabanmu sebelumnya: {before.message}")
        lumi, rana = context.results.get("lumi"), context.results.get("rana")
        if isinstance(lumi, LumiResult):
            lines.append(
                f"Lumi: {lumi.summary} Subjek: {', '.join(lumi.subjects)}. "
                f"Gaya: {', '.join(lumi.style)}. Dugaan medium: {lumi.medium_guess or 'tidak pasti'}. "
                f"Kekuatan: {'; '.join(lumi.strengths)}"
            )
        if isinstance(rana, RanaOutput):
            lines.append(f"Rana: {rana.evaluation} Kecocokan dengan niat: {rana.intention_reason}")
        nara = context.results.get("nara")
        if isinstance(nara, NaraResult):
            known = "sudah dihitung" if nara.price_range else "belum bisa dihitung"
            lines.append(
                f"Nara: {nara.audience} Dugaan: {'; '.join(nara.hypotheses)}. "
                f"Kisaran harga {known}."
            )
        return "\n".join(line for line in lines if line)
