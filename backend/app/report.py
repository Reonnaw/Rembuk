from typing import Protocol

from app.agents.base import SessionContext
from app.i18n import t
from app.models.common import AgentId, Strict
from app.models.report import ReportDraft, ReportRecommendation, ReportSection, SectionKey


class ReportBuilder(Protocol):
    def build(self, session: SessionContext, results: dict[str, Strict]) -> ReportDraft:
        """Plain code, no LLM call. `results` holds the newest result of each agent."""
        ...


class StructuredReport:
    def build(self, session: SessionContext, results: dict[str, Strict]) -> ReportDraft:
        # TODO(5): map results to sections as REPORT_SECTIONS in lib/domain/report.ts expects.
        # - Leave out sections nobody covered. Put Kavi's product_description in a recommendation
        #   with section "product_description".
        # - Use app.notes for market notes and prices. Say why a price range is missing.
        # - No stored results (older discussions): use the message texts, without recommendations.
        raise NotImplementedError("StructuredReport.build")


SECTIONS: dict[AgentId, SectionKey] = {
    "lumi": "visual_analysis",
    "rana": "artistic_evaluation",
    "nara": "audience",
    "kavi": "business",
}


class MockReport:
    def build(self, session: SessionContext, results: dict[str, Strict]) -> ReportDraft:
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
