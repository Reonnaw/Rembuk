"""Builds the report from stored results. Plain code: no LLM call and no statement of its own."""

from collections.abc import Collection, Iterable
from typing import Protocol

from pydantic import TypeAdapter, ValidationError

from app.agents.base import SessionContext
from app.i18n import Language, t
from app.models.agents import KaviResult, LumiResult, NaraResult, RanaResult
from app.models.common import AgentId, MarketNote, Strict
from app.models.report import (
    ReportDraft,
    ReportList,
    ReportRecommendation,
    ReportSection,
    SectionKey,
)
from app.notes import market_notes, price_sentence
from app.planning import READS


class ReportBuilder(Protocol):
    def build(
        self, session: SessionContext, results: dict[str, Strict], mocked: Collection[str] = ()
    ) -> ReportDraft:
        """`results` holds the newest result of each agent, `mocked` the agents that were mocks."""
        ...


class StructuredReport:
    def build(
        self, session: SessionContext, results: dict[str, Strict], mocked: Collection[str] = ()
    ) -> ReportDraft:
        return _Draft(session, mocked).build(results)


NOTES: TypeAdapter[MarketNote] = TypeAdapter(MarketNote)


class _Draft:
    """One report in progress. Sections without content are left out."""

    def __init__(self, session: SessionContext, mocked: Collection[str]):
        self._session = session
        self._language: Language = session.language
        self._mocked = mocked
        self._sections: list[ReportSection] = []
        self._recommendations: list[ReportRecommendation] = []

    def build(self, results: dict[str, Strict]) -> ReportDraft:
        lumi, rana = results.get("lumi"), results.get("rana")
        nara, kavi = results.get("nara"), results.get("kavi")
        if isinstance(lumi, LumiResult):
            self._overview(lumi)
            self._visual_analysis(lumi)
        if isinstance(rana, RanaResult):
            self._artistic_evaluation(rana)
        self._strengths_weaknesses(
            lumi if isinstance(lumi, LumiResult) else None,
            rana if isinstance(rana, RanaResult) else None,
        )
        if isinstance(nara, NaraResult):
            self._market(nara)
        if isinstance(kavi, KaviResult):
            self._business(kavi)
        self._from_messages(results)
        return ReportDraft(sections=self._sections, recommendations=self._recommendations)

    def _t(self, key: str, **values: object) -> str:
        return t(f"report_{key}", self._language, **values)

    def _section(
        self,
        key: SectionKey,
        agents: tuple[AgentId, ...],
        body: str,
        lists: Iterable[tuple[str, Iterable[str]]] = (),
        notes: list[MarketNote] | None = None,
    ) -> None:
        # Sentences that code writes carry no mock label, so the section says it.
        sources = {source for agent in agents for source in (agent, *READS[agent])}
        names = [
            a.capitalize() for a in READS["kavi"] + ("kavi",) if a in sources & {*self._mocked}
        ]
        if names:
            body = f"{body}\n\n{t('based_on_mock', self._language, names=', '.join(names))}"
        filled = [(title, _texts(items)) for title, items in lists]
        self._sections.append(
            ReportSection(
                key=key,
                body=body,
                lists=[
                    ReportList(title=self._t(title), items=items)
                    for title, items in filled
                    if items
                ],
                market_notes=notes or [],
            )
        )

    def _recommend(self, section: SectionKey, agent: AgentId, items: Iterable[str]) -> bool:
        texts = _texts(items)
        self._recommendations += [
            ReportRecommendation(section=section, agent=agent, text=text) for text in texts
        ]
        return bool(texts)

    def _overview(self, lumi: LumiResult) -> None:
        artwork, discussion = self._session.artwork, self._session.discussion
        title = (artwork.title or "").strip() or t("untitled", self._language)
        notes = [m.body for m in self._session.request.messages if m.author == "artist"]
        self._section(
            "overview",
            ("lumi",),
            f"{title}, {artwork.width} × {artwork.height} px. {lumi.summary}",
            [
                ("intention", [discussion.intention]),
                ("desired_outcome", [discussion.desired_outcome]),
                ("artist_notes", notes),
            ],
        )

    def _visual_analysis(self, lumi: LumiResult) -> None:
        composition = lumi.composition
        parts = [
            self._t(name, text=text.strip().rstrip("."))
            for name, text in (
                ("focal_point", composition.focal_point),
                ("balance", composition.balance),
                ("negative_space", composition.negative_space),
            )
            if text.strip()
        ]
        self._section(
            "visual_analysis",
            ("lumi",),
            " ".join(parts) or lumi.summary,
            [
                ("subjects", lumi.subjects),
                ("style", lumi.style),
                ("medium_guess", [lumi.medium_guess or ""]),
                ("palette", lumi.palette),
                ("visible_text", lumi.visible_text),
                ("uncertainties", lumi.uncertainties),
            ],
        )

    def _artistic_evaluation(self, rana: RanaResult) -> None:
        match = self._t(f"match_{rana.intention_match}")
        self._section(
            "artistic_evaluation",
            ("rana",),
            rana.evaluation,
            [("intention_match", [f"{match} {rana.intention_reason}".strip()])],
        )

    def _strengths_weaknesses(self, lumi: LumiResult | None, rana: RanaResult | None) -> None:
        found: list[tuple[AgentId, LumiResult | RanaResult]] = []
        if lumi:
            found.append(("lumi", lumi))
        if rana:
            found.append(("rana", rana))
        agents: tuple[AgentId, ...] = tuple(agent for agent, _ in found)
        by = self._t("compiled_from", names=", ".join(a.capitalize() for a in agents))
        strengths = [f"{a.capitalize()}: {x}" for a, r in found for x in _texts(r.strengths)]
        weaknesses = [f"{a.capitalize()}: {x}" for a, r in found for x in _texts(r.weaknesses)]
        if strengths or weaknesses:
            lists = [("strengths", strengths), ("weaknesses", weaknesses)]
            self._section("strengths_weaknesses", agents, by, lists)
        added = [self._recommend("improvements", a, r.recommendations) for a, r in found]
        if any(added):
            self._section("improvements", agents, self._t("improvements_body"))

    def _market(self, nara: NaraResult) -> None:
        self._section("audience", ("nara",), nara.audience)
        self._recommend("audience", "nara", nara.recommendations)
        self._section(
            "market_insights",
            ("nara",),
            price_sentence(nara, self._language),
            notes=market_notes(nara, self._language),
        )

    def _business(self, kavi: KaviResult) -> None:
        self._section("business", ("kavi",), kavi.positioning)
        self._recommend("business", "kavi", kavi.recommendations)
        if self._recommend("product_description", "kavi", [kavi.product_description or ""]):
            self._section("product_description", ("kavi",), self._t("product_description_body"))

    def _from_messages(self, results: dict[str, Strict]) -> None:
        """Older discussions have replies but no stored results. Their text is used as it is."""
        for agent, key in FROM_MESSAGE.items():
            if agent in results:
                continue
            replies = [m for m in self._session.request.messages if m.author == agent]
            if not replies or not replies[-1].body.strip():
                continue
            notes: list[MarketNote] = []
            for raw in replies[-1].market_notes:
                try:
                    notes.append(NOTES.validate_python(raw))
                except ValidationError:
                    continue
            self._section(key, (agent,), replies[-1].body, notes=notes)


def _texts(items: Iterable[str]) -> list[str]:
    """Without empty and repeated items."""
    return list(dict.fromkeys(text for item in items if (text := item.strip())))


FROM_MESSAGE: dict[AgentId, SectionKey] = {
    "lumi": "visual_analysis",
    "rana": "artistic_evaluation",
    "nara": "market_insights",
    "kavi": "business",
}

SECTIONS: dict[AgentId, SectionKey] = {
    "lumi": "visual_analysis",
    "rana": "artistic_evaluation",
    "nara": "audience",
    "kavi": "business",
}


class MockReport:
    def build(
        self, session: SessionContext, results: dict[str, Strict], mocked: Collection[str] = ()
    ) -> ReportDraft:
        text = f"{t('mock', session.language)} " + (
            "Contoh isi laporan." if session.language == "id" else "Example report text."
        )
        present: list[AgentId] = [agent for agent in SECTIONS if results.get(agent)]
        return ReportDraft(
            sections=[
                ReportSection(key="overview", body=text),
                *(ReportSection(key=SECTIONS[agent], body=text) for agent in present),
            ],
            recommendations=[
                ReportRecommendation(section=SECTIONS[agent], agent=agent, text=text)
                for agent in present
            ],
        )
