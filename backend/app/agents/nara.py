from app.agents.base import AgentContext
from app.auth import AuthedUser
from app.llm.base import LLM
from app.models.agents import NaraResult
from app.repository import Repository
from app.search.base import SearchProvider


class Nara:
    def __init__(self, model: str, llm: LLM, search: SearchProvider, repository: Repository):
        self.model = model
        self._llm = llm
        self._search = search
        self._repository = repository

    async def run(self, context: AgentContext) -> NaraResult:
        # TODO(3d): the search loop. Code decides when to stop, not the model.
        # - First round: Lumi's search_terms. For a follow-up note, ask for new terms instead.
        # - Each round: one Indonesian and one English query, through _cached_search, with a
        #   tool_call and a tool_result event for each.
        # - Keep hits with a readable price, the product type context.product_type and a unique URL.
        #   Give them ids c1, c2, ... The model only ever sees and returns those ids.
        # - Fewer than MIN_COMPARABLES in one currency: structured("nara_terms", ..., SearchTerms)
        #   and search again, up to MAX_SEARCH_ROUNDS in total.
        # TODO(3e): write the prompt and call self._llm.structured("nara", ..., NaraOutput).
        # - Set `relevant` from relevant_source_ids, then call pricing.price_range.
        # - SearchUnavailable: search_status "unavailable", no comparables, hypotheses only.
        # - app/notes.py turns the result into market notes and the sentence about prices.
        raise NotImplementedError("Nara.run")

    async def _cached_search(self, user: AuthedUser, query: str, language: str):
        # TODO(3f): key = SHA-256 of provider, language and the normalized query. Keep the original
        # retrieved_at of a cached result.
        raise NotImplementedError("Nara._cached_search")
