"""Asking prices. Plain code, so no model can invent or change an amount."""

import re
from collections import defaultdict
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.models.agents import Comparable, PriceRange
from app.models.common import Money, ProductType

MIN_COMPARABLES = 3
MAX_SEARCH_ROUNDS = 3  # the first search and two more

CURRENCIES = {
    "rp": "IDR",
    "idr": "IDR",
    "us$": "USD",
    "usd": "USD",
    "$": "USD",  # Only when the page itself says USD.
    "€": "EUR",
    "£": "GBP",
}
MULTIPLIERS = {"rb": 1_000, "ribu": 1_000, "k": 1_000, "jt": 1_000_000, "juta": 1_000_000}

PRICE = re.compile(
    r"(?<![a-z])(?P<currency>rp|idr|us\$|usd|\$|€|£)\.?\s*(?P<number>\d[\d.,]*)"
    r"(?:\s*(?P<unit>ribu|rb|juta|jt|k)\b)?(?P<range>\s*(?:-|–|—|sampai|to|s/d)\s*\d)?",
    re.IGNORECASE,
)
# An amount right after one of these is not the price of the product.
NOT_A_PRICE = re.compile(
    r"(ongkir|ongkos kirim|shipping|postage|hemat|diskon|save|voucher|cashback|cicilan)\W*$",
    re.IGNORECASE,
)


# A price with a label that says it is the current one.
LABELLED = re.compile(
    r"(?<!regular )(?<!original )(?:add to cart|sale price|price|total|harga)\s*[:·-]?\s*$",
    re.IGNORECASE,
)
SAYS_USD = re.compile(r"\bUSD\b|US\$")
MIN_TITLE = 15
MAX_OFFERS_PER_PAGE = 5


@dataclass(frozen=True)
class Offer:
    title: str
    price: Money
    url: str | None = None


def _number(text: str) -> Decimal | None:
    text = text.rstrip(".,")
    if re.fullmatch(r"\d{1,3}([.,]\d{3})(\1|[.,]\d{3})*([.,]\d{1,2})?", text):
        decimals = re.search(r"[.,](\d{1,2})$", text)
        whole = text[: decimals.start()] if decimals else text
        value = re.sub(r"[.,]", "", whole) + (f".{decimals[1]}" if decimals else "")
        return Decimal(value)
    if re.fullmatch(r"\d+([.,]\d{1,2})?", text):
        return Decimal(text.replace(",", "."))
    return None


def _money(amount: Decimal, currency: str) -> Money:
    step = Decimal(1) if currency == "IDR" else Decimal("0.01")
    amount = amount.quantize(step, ROUND_HALF_UP)
    text = f"{amount:f}"
    return Money(amount=text.removesuffix(".00"), currency=currency)


def _read(match: re.Match) -> Money | None:
    currency = CURRENCIES[match["currency"].lower()]
    value = _number(match["number"])
    if value is None or match["range"]:
        return None
    value *= MULTIPLIERS.get((match["unit"] or "").lower(), 1)
    # "Rp 150" is almost always a shortened or broken amount.
    if value <= 0 or value >= 10**12 or (currency == "IDR" and value < 1_000):
        return None
    return _money(value, currency)


def mentions_money(text: str) -> bool:
    """True when a text names an amount. Used to keep prices out of what agents write."""
    return (
        PRICE.search(text) is not None
        or re.search(r"\d[\d.,]*\s*(ribu|rb|juta|jt|rupiah|dollars?|dolar)\b", text, re.IGNORECASE)
        is not None
    )


def read_price(snippet: str, dollars_are_usd: bool = False) -> Money | None:
    """The one clear price in a text. None when there are several, or the currency is unclear."""
    found = {}
    for match in PRICE.finditer(snippet):
        if match["currency"] == "$" and not dollars_are_usd:
            continue
        if NOT_A_PRICE.search(snippet[max(0, match.start() - 20) : match.start()]):
            continue
        price = _read(match)
        if price is None:
            return None
        found[str(price)] = price
    return next(iter(found.values())) if len(found) == 1 else None


def _plain(line: str) -> tuple[str, str | None]:
    """A Markdown line as text, and the last link in it."""
    line = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", line)
    links = re.findall(r"\]\((https?://[^)\s]+)", line)
    line = re.sub(r"\]\([^)]*\)", " ", line)
    line = re.sub(r"[\[\]*#|_`\\]", " ", line)
    return " ".join(line.split()), links[-1] if links else None


def read_list(text: str) -> list[Offer]:
    """Offers on a page that lists products: a title, then its price on the same or next line."""
    usd = SAYS_USD.search(text) is not None
    offers: list[Offer] = []
    title, url = "", None
    for raw in text.splitlines():
        line, link = _plain(raw)
        if not line:
            continue
        match = next(
            (m for m in PRICE.finditer(line) if m["currency"] != "$" or usd),
            None,
        )
        if match is None:
            title, url = line, link
            continue
        before = line[: match.start()].strip(" -–:·")
        if len(before) >= MIN_TITLE:
            title, url = before, link
        price = _read(match)
        # The first price after a title is the current one. Later ones are old prices.
        if price and len(title) >= MIN_TITLE and not NOT_A_PRICE.search(line[: match.start()]):
            offers.append(Offer(title[:200], price, link or url))
        title, url = "", None
    return offers


def read_offers(title: str, snippet: str, text: str = "") -> list[Offer]:
    """Every clear offer on a page. A product page gives one, a page with a list gives several."""
    text = re.sub(r"(?i)\bfrom\$", "From $", text)
    usd = SAYS_USD.search(f"{snippet} {text}") is not None
    for part in (title, snippet, text):
        price = read_price(part, usd)
        if price:
            return [Offer(title, price)]
    listed = read_list(text)
    if len(listed) >= MIN_COMPARABLES:
        return listed
    for match in PRICE.finditer(text):
        if match["currency"] == "$" and not usd:
            continue
        if LABELLED.search(text[max(0, match.start() - 30) : match.start()]):
            price = _read(match)
            if price:
                return [Offer(title, price)]
    return listed


def _quantile(values: list[Decimal], share: Decimal) -> Decimal:
    position = share * (len(values) - 1)
    below = int(position)
    above = min(below + 1, len(values) - 1)
    return values[below] + (values[above] - values[below]) * (position - below)


def largest_group(
    comparables: list[Comparable], product_type: ProductType
) -> tuple[str, list[Comparable]]:
    """Rupiah when there is enough, else the currency with the most. Never converts currencies."""
    groups: dict[str, dict[tuple[str, str], Comparable]] = defaultdict(dict)
    for comparable in comparables:
        if comparable.product_type == product_type:
            groups[comparable.price.currency].setdefault(
                (comparable.url, comparable.title), comparable
            )
    if not groups:
        return "", []
    if len(groups.get("IDR", {})) >= MIN_COMPARABLES:
        currency = "IDR"
    else:
        currency = max(groups, key=lambda c: len(groups[c]))
    return currency, list(groups[currency].values())


def price_range(comparables: list[Comparable], product_type: ProductType) -> PriceRange | None:
    currency, group = largest_group([c for c in comparables if c.relevant], product_type)
    if len(group) < MIN_COMPARABLES:
        return None
    values = sorted(Decimal(c.price.amount) for c in group)
    if len(values) < 5:
        method, low, high = "min_max", values[0], values[-1]
    else:
        method = "quartiles"
        low, high = _quantile(values, Decimal("0.25")), _quantile(values, Decimal("0.75"))
    return PriceRange(
        product_type=product_type,
        low=_money(low, currency),
        high=_money(high, currency),
        method=method,
        source_ids=[c.id for c in group],
    )
