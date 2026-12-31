import hashlib
import json
import logging
import re
from dataclasses import asdict
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from uuid import uuid4

from app.agents.base import AgentContext
from app.auth import AuthedUser
from app.errors import ApiError
from app.i18n import Language
from app.llm.base import LLM, Prompt
from app.models.agents import (
    Comparable,
    LumiResult,
    NaraOutput,
    NaraResult,
    PriceRange,
    SearchTerms,
)
from app.models.common import ProductType
from app.models.events import ToolCallEvent, ToolResultEvent
from app.notes import price_sentence
from app.pricing import (
    MAX_OFFERS_PER_PAGE,
    MAX_SEARCH_ROUNDS,
    MIN_COMPARABLES,
    Offer,
    largest_group,
    mentions_money,
    price_range,
    read_offers,
)
from app.prompts import NARA, NARA_TERMS, instructions
from app.repository import Repository
from app.search.base import SearchHit, SearchProvider, SearchUnavailable

log = logging.getLogger(__name__)

HITS_PER_QUERY = 10
MAX_COMPARABLES = 10
MAX_CANDIDATES = 60

# Phrased the way shops write, so they come before articles and printing services.
QUERIES: dict[ProductType, dict[Language, str]] = {
    "digital_download": {
        "id": "jual file digital {} harga",
        "en": "{} digital download price USD",
    },
    "print": {"id": "jual poster dinding {} harga", "en": "{} art print price USD"},
    "sticker": {"id": "jual stiker {} harga", "en": "{} sticker price USD"},
    "merchandise": {"id": "jual merchandise {} harga", "en": "{} merchandise price USD"},
    "commission": {
        "id": "jasa ilustrasi {} harga",
        "en": "{} illustration commission price USD",
    },
}
# Printing services, empty frames and stands are not artwork.
NOT_ART = re.compile(
    r"custom|request|jasa cetak|cetak murah|percetakan|akrilik|acrylic|display|snapframe|"
    r"\bstand\b|signage|sign frame|papan (tulis|display|tiang)|template",
    re.IGNORECASE,
)
# A page counts as the same kind of product only when it says so.
DIGITAL = r"digital download|instant download|printable|file digital|digital file|unduh"
SAME_PRODUCT: dict[ProductType, str] = {
    "digital_download": DIGITAL,
    "print": r"\bprints?\b|\bposters?\b|cetak|kanvas|canvas",
    "sticker": r"stiker|\bstickers?\b",
    "merchandise": r"merch|kaos|tote|\bmugs?\b|t-?shirt|gantungan|keychain",
    "commission": r"komisi|commission|jasa (ilustrasi|gambar|lukis)",
}
# Advice about prices is not something for sale.
ARTICLE = re.compile(
    r"how (much|to)\b|guide|pricing|tips\b|cara (menghitung|menentukan)|panduan|berapa harga",
    re.IGNORECASE,
)
PAINTING = re.compile(r"lukisan|painting", re.IGNORECASE)
TRACKING = re.compile(r"^(utm_.*|fbclid|gclid|srsltid|ref|ref_.*|spm)$", re.IGNORECASE)


def clean_url(url: str) -> str | None:
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        return None
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if not TRACKING.match(k)])
    return urlunsplit((parts.scheme, parts.netloc.lower(), parts.path.rstrip("/"), query, ""))


def is_same_product(text: str, product_type: ProductType) -> bool:
    if product_type == "print" and re.search(DIGITAL, text, re.IGNORECASE):
        return False
    # An original painting costs far more than a print of it.
    if product_type == "print" and PAINTING.search(text):
        return re.search(r"poster|\bprints?\b|cetak", text, re.IGNORECASE) is not None
    return re.search(SAME_PRODUCT[product_type], text, re.IGNORECASE) is not None


# Words that say what a thing is, not what it shows.
COMMON = set(
    "jual poster dinding ilustrasi lukisan seni gambar cetak karya gaya dan di dengan yang untuk "
    "art print prints illustration illustrated painting style artwork wall the with and for of "
    "digital abstrak abstract modern".split()
)
# The same subject in both languages, for shops that mix them.
ALSO = {
    "lanskap": {"landscape", "pemandangan"},
    "landscape": {"lanskap", "pemandangan"},
    "pemandangan": {"landscape", "lanskap"},
}


def subject_words(phrases: list[str]) -> set[str]:
    words = {w for p in phrases for w in re.findall(r"[a-z]{4,}", p.lower())} - COMMON
    return words | {other for word in words for other in ALSO.get(word, ())}


class Found:
    """Comparables collected so far. The ones that look most like the artwork come first."""

    def __init__(self, product_type: ProductType, subjects: list[str] | None = None):
        self.words = subject_words(subjects or [])
        self.candidates: list[Comparable] = []
        self.product_type = product_type
        self.snippets: dict[str, str] = {}

    def add(self, hit: SearchHit) -> int:
        """Adds every usable offer on this page and says how many there were."""
        offers = read_offers(hit.title, hit.snippet, hit.text)
        if len(offers) == 1 and offers[0].title == hit.title:
            return int(self._add(hit, offers[0], f"{hit.title} {hit.snippet}"))
        added = 0
        for offer in offers:
            if added < MAX_OFFERS_PER_PAGE:
                added += self._add(hit, offer, offer.title)
        return added

    def _add(self, hit: SearchHit, offer: Offer, about: str) -> bool:
        url = clean_url(offer.url or hit.url)
        title = offer.title[:200]
        if (
            url is None
            or len(self.candidates) >= MAX_CANDIDATES
            or any(c.title.lower() == title.lower() for c in self.candidates)
            # A title that says "painting" is judged alone. Other titles may lean on the page.
            or not is_same_product(title if PAINTING.search(title) else about, self.product_type)
            or ARTICLE.search(title)
            or (self.product_type != "commission" and NOT_ART.search(title))
        ):
            return False
        key = f"c{len(self.candidates) + 1}"
        self.candidates.append(
            Comparable(
                id=key,
                title=title,
                url=url,
                product_type=self.product_type,
                price=offer.price,
                retrieved_at=hit.retrieved_at,
                relevant=False,
            )
        )
        self.snippets[key] = " ".join(hit.snippet.split())[:200] if title == hit.title else ""
        return True

    def _score(self, comparable: Comparable) -> int:
        return len(self.words & set(re.findall(r"[a-z]{4,}", comparable.title.lower())))

    @property
    def comparables(self) -> list[Comparable]:
        return sorted(self.candidates, key=self._score, reverse=True)[:MAX_COMPARABLES]

    @property
    def enough(self) -> bool:
        """Enough of them must share a subject with the artwork, when we know the subject."""
        alike = [c for c in self.candidates if not self.words or self._score(c)]
        return len(largest_group(alike, self.product_type)[1]) >= MIN_COMPARABLES


class Nara:
    def __init__(self, model: str, llm: LLM, search: SearchProvider, repository: Repository):
        self.model = model
        self._llm = llm
        self._search = search
        self._repository = repository

    async def run(self, context: AgentContext) -> NaraResult:
        assert context.product_type is not None  # app/planning.py waits until it is known
        lumi = context.results.get("lumi")
        about = [*lumi.subjects, *lumi.search_terms.id, *lumi.search_terms.en] if isinstance(
            lumi, LumiResult
        ) else []
        found = Found(context.product_type, about)
        before = context.results.get("nara")
        if isinstance(before, NaraResult):
            # A follow-up question starts from what was already found.
            found.candidates = [
                c.model_copy(update={"relevant": False, "id": f"c{number}"})
                for number, c in enumerate(before.comparables, 1)
                if c.product_type == context.product_type
            ]
        rounds, available = await self._collect(context, found)

        prompt = self._prompt(context, found)
        output = await self._llm.structured("nara", prompt, NaraOutput)
        if mentions_money(output.message) or mentions_money(output.audience):
            rule = "Jawaban sebelumnya ditolak: hapus semua angka harga dan perkiraan biaya."
            again = Prompt(f"{prompt.instructions}\n\n{rule}", prompt.data)
            output = await self._llm.structured("nara", again, NaraOutput)
            if mentions_money(output.message) or mentions_money(output.audience):
                raise ApiError("invalid_output")
        output = self._only_supported(output, found)
        relevant = set(output.relevant_source_ids)
        comparables = [
            c.model_copy(update={"relevant": c.id in relevant}) for c in found.comparables
        ]
        prices = price_range(comparables, context.product_type)
        if prices:
            status = "ok"
        else:
            status = "insufficient" if available or comparables else "unavailable"
        result = NaraResult(
            **output.model_dump(),
            comparables=comparables,
            price_range=prices,
            search_rounds=rounds,
            search_status=status,
        )
        await self._show_calculation(context, result, prices)
        return result

    def _only_supported(self, output: NaraOutput, found: Found) -> NaraOutput:
        """Drops claims the model cannot have read. A link must never lend them credibility."""
        findings = []
        for finding in output.findings:
            source = found.snippets.get(finding.source_id, "")
            numbers = set(re.findall(r"\d+", finding.text))
            if (
                source
                and not mentions_money(finding.text)
                and numbers <= set(re.findall(r"\d+", source))
            ):
                findings.append(finding)
        return output.model_copy(
            update={
                "findings": findings,
                "hypotheses": [h for h in output.hypotheses if not mentions_money(h)],
                "recommendations": [r for r in output.recommendations if not mentions_money(r)],
            }
        )

    async def _collect(self, context: AgentContext, found: Found) -> tuple[int, bool]:
        """Searches until there is enough. Code decides when to stop, not the model."""
        used: list[str] = []
        for number in range(1, MAX_SEARCH_ROUNDS + 1):
            if found.enough:
                return number - 1, True
            terms = await self._terms(context, number, used)
            languages: tuple[Language, ...] = ("id", "en")
            for language in languages:
                phrase = next((x for x in getattr(terms, language) if x.strip()), None)
                if phrase is None:
                    continue
                used.append(phrase)
                if not await self._search_once(context, found, phrase, language, number):
                    return number, False
        return MAX_SEARCH_ROUNDS, True

    async def _terms(self, context: AgentContext, number: int, used: list[str]) -> SearchTerms:
        lumi = context.results.get("lumi")
        known = lumi.search_terms if isinstance(lumi, LumiResult) else None
        if number == 1 and known and "nara" not in context.results:
            return known
        note = context.session.request.open_request
        lines = [
            f"Jenis produk: {context.product_type}",
            f"Karya: {lumi.summary}" if isinstance(lumi, LumiResult) else "",
            f"Catatan seniman: {note.body[:200]}" if note else "",
            f"Kata kunci sebelumnya: {'; '.join(used) or 'belum ada'}",
        ]
        prompt = Prompt(
            instructions(NARA_TERMS, context.session.language),
            "\n".join(line for line in lines if line),
        )
        try:
            return await self._llm.structured("nara_terms", prompt, SearchTerms)
        except ApiError:
            if known is None:
                raise
            # Lumi's other phrases are still worth trying.
            return SearchTerms(id=known.id[number - 1 :], en=known.en[number - 1 :])

    async def _search_once(
        self, context: AgentContext, found: Found, phrase: str, language: Language, number: int
    ) -> bool:
        """One query, shown as a tool. False when the search service does not work."""
        indonesian = context.session.language == "id"
        query = QUERIES[found.product_type][language].format(phrase)
        call_id = uuid4().hex
        await context.emit(
            ToolCallEvent(
                call_id=call_id,
                step_id=context.step.id,
                agent="nara",
                tool="web_search",
                input={"query": query, "language": language, "round": number},
            )
        )
        cached = False
        try:
            hits, cached = await self._cached_search(context.session.user, query, language)
        except SearchUnavailable:
            count, status = 0, "error"
            summary = "Pencarian gagal." if indonesian else "The search failed."
        else:
            count = sum(found.add(hit) for hit in hits)
            status = "ok" if count else "empty"
            summary = (
                f"{count} pembanding baru dengan harga."
                if indonesian
                else f"{count} new listings with a price."
            )
        await context.emit(
            ToolResultEvent(
                call_id=call_id,
                agent="nara",
                tool="web_search",
                status=status,
                summary=summary,
                result_count=count,
                cached=cached,
            )
        )
        return status != "error"

    async def _cached_search(
        self, user: AuthedUser, query: str, language: Language
    ) -> tuple[list[SearchHit], bool]:
        parts = ["tavily-pages", language, " ".join(query.lower().split())]
        key = hashlib.sha256(json.dumps(parts).encode()).hexdigest()
        try:
            stored = await self._repository.get_cached_search(user, key)
            if stored is not None:
                return [SearchHit(**row) for row in stored.results], True
        except (ApiError, TypeError):
            log.warning("search cache could not be read")
        hits = await self._search.search(query, language, HITS_PER_QUERY)
        try:
            await self._repository.cache_search(user, key, [asdict(hit) for hit in hits])
        except ApiError:
            log.warning("search cache could not be written")
        return hits, False

    def _prompt(self, context: AgentContext, found: Found) -> Prompt:
        """Prices are left out on purpose. Code shows them."""
        discussion = context.session.discussion
        note = context.session.request.open_request
        lumi = context.results.get("lumi")
        lines = [
            f"Pertanyaan seniman yang harus dijawab: {note.body}" if note else "",
            f"Tugas: {context.step.task}",
            f"Jenis produk: {context.product_type}",
            f"Niat seniman: {discussion.intention}",
            f"Hasil yang diinginkan: {discussion.desired_outcome}",
            f"Karya: {lumi.summary} Gaya: {', '.join(lumi.style)}"
            if isinstance(lumi, LumiResult)
            else "",
            f"Jumlah pembanding: {len(found.comparables)}",
        ]
        for c in found.comparables:
            row = {"source_id": c.id, "judul": c.title, "cuplikan": found.snippets.get(c.id, "")}
            lines.append(json.dumps(row, ensure_ascii=False))
        return Prompt(
            instructions(NARA, context.session.language), "\n".join(line for line in lines if line)
        )

    async def _show_calculation(
        self, context: AgentContext, result: NaraResult, prices: PriceRange | None
    ) -> None:
        call_id = uuid4().hex
        count = sum(c.relevant for c in result.comparables)
        await context.emit(
            ToolCallEvent(
                call_id=call_id,
                step_id=context.step.id,
                agent="nara",
                tool="price_calculator",
                input={"comparables": count},
            )
        )
        await context.emit(
            ToolResultEvent(
                call_id=call_id,
                agent="nara",
                tool="price_calculator",
                status="ok" if prices else "empty",
                summary=price_sentence(result, context.session.language),
                result_count=count,
            )
        )
