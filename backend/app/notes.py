"""Turns Nara's structured result into what the artist sees. Code fills in every link and price."""

from decimal import Decimal

from app.i18n import Language, t
from app.models.agents import NaraResult
from app.models.common import HypothesisNote, MarketNote, Money, RetrievedNote

SYMBOLS = {"USD": "US$", "EUR": "€", "GBP": "£"}


def show_money(money: Money, language: Language) -> str:
    """For people to read: Rp50.380 in Indonesian, IDR 50,380 in English."""
    amount = Decimal(money.amount)
    text = f"{amount:,.0f}" if amount == amount.to_integral() else f"{amount:,.2f}"
    if language == "id":
        text = text.translate(str.maketrans(",.", ".,"))
    if money.currency == "IDR":
        return f"Rp{text}" if language == "id" else f"IDR {text}"
    symbol = SYMBOLS.get(money.currency)
    return f"{symbol}{text}" if symbol else f"{money.currency} {text}"


def market_notes(result: NaraResult, language: Language) -> list[MarketNote]:
    sources = {c.id: c for c in result.comparables}
    notes: list[MarketNote] = []
    for comparable in result.comparables:
        if comparable.relevant:
            notes.append(
                RetrievedNote(
                    text=t("asking_price", language, price=show_money(comparable.price, language)),
                    source_title=comparable.title,
                    source_url=comparable.url,
                    retrieved_at=comparable.retrieved_at,
                )
            )
    for finding in result.findings:
        source = sources.get(finding.source_id)
        if source is None:
            notes.append(HypothesisNote(text=finding.text))
        else:
            notes.append(
                RetrievedNote(
                    text=finding.text,
                    source_title=source.title,
                    source_url=source.url,
                    retrieved_at=source.retrieved_at,
                )
            )
    notes += [HypothesisNote(text=text) for text in result.hypotheses if text.strip()]
    return notes


def price_sentence(result: NaraResult, language: Language) -> str:
    if result.search_status == "unavailable":
        return t("search_unavailable", language)
    if result.price_range is None:
        return t("no_price_range", language)
    found = result.price_range
    return t(
        "price_range",
        language,
        count=len(found.source_ids),
        low=show_money(found.low, language),
        high=show_money(found.high, language),
    )
