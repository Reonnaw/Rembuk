"""Mock agents, chosen by name in MOCK_AGENTS.

Every text starts with [DATA TIRUAN] or [MOCK DATA], and links point to example.com.
Nothing here calls a model or reads the content of an image.
"""

import asyncio
from datetime import UTC, datetime

from app.agents.base import Agent, AgentContext, SessionContext, Team
from app.i18n import Language, t
from app.models import agents as m
from app.models.common import AgentId, Money, ProductType, Strict
from app.models.events import ToolCallEvent, ToolResultEvent
from app.planning import standard_plan

# Stored with each result. The runner uses it to tell mock results from real ones.
MODEL = "mock"

# Enough to try both paths of the product type question. The real check belongs to the Orchestrator.
WORDS: dict[str, ProductType] = {
    "cetakan": "print",
    "print": "print",
    "stiker": "sticker",
    "sticker": "sticker",
    "unduhan": "digital_download",
    "download": "digital_download",
    "merchandise": "merchandise",
    "komisi": "commission",
    "commission": "commission",
}


def label(language: Language, indonesian: str, english: str) -> str:
    return f"{t('mock', language)} {indonesian if language == 'id' else english}"


class MockPlanner:
    model = MODEL

    async def plan(self, session: SessionContext, results: dict[str, Strict]) -> m.PlanOutput:
        plan = standard_plan(session, results)
        text = session.request.artist_text.lower()
        word = next((w for w in WORDS if w in text), None)
        return plan.model_copy(
            update={
                "reason": label(session.language, "Rencana contoh.", "Example plan."),
                "product_type": WORDS[word] if word else None,
                "product_type_quote": word,
            }
        )


class _Mock:
    model = MODEL

    def __init__(self, pause_s: float):
        self._pause_s = pause_s

    async def _tool(self, context: AgentContext, tool, tool_input, summary, count=None):
        call_id = f"{context.step.id}-{tool}"
        agent = context.step.agent
        await context.emit(
            ToolCallEvent(
                call_id=call_id, step_id=context.step.id, agent=agent, tool=tool, input=tool_input
            )
        )
        await asyncio.sleep(self._pause_s)
        await context.emit(
            ToolResultEvent(
                call_id=call_id,
                agent=agent,
                tool=tool,
                status="ok",
                summary=summary,
                result_count=count,
            )
        )


class MockLumi(_Mock):
    async def run(self, context: AgentContext) -> m.LumiResult:
        language = context.session.language
        image = await context.load_image()
        text = label(language, "Contoh deskripsi visual.", "Example visual description.")
        await self._tool(context, "read_image", {}, text)
        return m.LumiResult(
            message=text,
            summary=text,
            subjects=[text],
            medium_guess=None,
            style=[text],
            composition=m.Composition(focal_point=text, balance=text, negative_space=text),
            palette=[text],
            visible_text=[],
            strengths=[text],
            weaknesses=[text],
            uncertainties=[text],
            recommendations=[text],
            search_terms=m.SearchTerms(id=["contoh"], en=["example"]),
            image_sha256=image.sha256,
        )


class MockRana(_Mock):
    async def run(self, context: AgentContext) -> m.RanaResult:
        await asyncio.sleep(self._pause_s)
        text = label(context.session.language, "Contoh kritik karya.", "Example critique.")
        return m.RanaResult(
            message=text,
            evaluation=text,
            intention_match="unclear",
            intention_reason=text,
            strengths=[text],
            weaknesses=[text],
            recommendations=[text],
        )


class MockNara(_Mock):
    async def run(self, context: AgentContext) -> m.NaraResult:
        language = context.session.language
        product_type = context.product_type
        assert product_type is not None  # app/planning.py defers Nara until it is known
        text = label(language, "Contoh analisis pasar.", "Example market analysis.")
        now = datetime.now(UTC).isoformat()
        amounts = {"c1": "100000", "c2": "150000", "c3": "200000"}
        await self._tool(
            context, "web_search", {"query": text, "language": language, "round": 1}, text, 3
        )
        return m.NaraResult(
            message=text,
            audience=text,
            relevant_source_ids=list(amounts),
            findings=[m.Finding(text=text, source_id="c1")],
            hypotheses=[text],
            recommendations=[text],
            comparables=[
                m.Comparable(
                    id=key,
                    title=f"{t('mock', language)} {key}",
                    url=f"https://example.com/{key}",
                    product_type=product_type,
                    price=Money(amount=amount, currency="IDR"),
                    retrieved_at=now,
                    relevant=True,
                )
                for key, amount in amounts.items()
            ],
            price_range=m.PriceRange(
                product_type=product_type,
                low=Money(amount="100000", currency="IDR"),
                high=Money(amount="200000", currency="IDR"),
                method="min_max",
                source_ids=list(amounts),
            ),
            search_rounds=1,
            search_status="ok",
        )


class MockKavi(_Mock):
    async def run(self, context: AgentContext) -> m.KaviResult:
        await asyncio.sleep(self._pause_s)
        language = context.session.language
        text = label(language, "Contoh strategi dan draf.", "Example strategy and draft.")
        selling = context.session.discussion.objective == "prepare_for_selling"
        return m.KaviResult(
            message=text,
            positioning=text,
            recommendations=[text],
            product_description=text,
            listing_draft=m.ListingDraft(
                title=text, description=text, tags=["contoh"], license=text
            )
            if selling
            else None,
        )


def mock_team(pause_s: float = 0.6) -> Team:
    agents: dict[AgentId, Agent] = {
        "lumi": MockLumi(pause_s),
        "rana": MockRana(pause_s),
        "nara": MockNara(pause_s),
        "kavi": MockKavi(pause_s),
    }
    return Team(MockPlanner(), agents)
