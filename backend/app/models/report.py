from typing import Literal

from app.models.common import AgentId, MarketNote, Strict, Text

SectionKey = Literal[
    "overview",
    "visual_analysis",
    "artistic_evaluation",
    "strengths_weaknesses",
    "improvements",
    "audience",
    "market_insights",
    "business",
    "product_description",
]


class ReportList(Strict):
    title: Text
    items: list[Text]


class ReportSection(Strict):
    key: SectionKey
    body: Text
    lists: list[ReportList] = []
    market_notes: list[MarketNote] = []


class ReportRecommendation(Strict):
    section: SectionKey
    agent: AgentId
    text: Text


class ReportDraft(Strict):
    sections: list[ReportSection]
    recommendations: list[ReportRecommendation]
