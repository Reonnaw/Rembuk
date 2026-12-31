"""Asking prices. Plain code, so no model can invent or change an amount."""

from app.models.agents import Comparable, PriceRange
from app.models.common import Money, ProductType

MIN_COMPARABLES = 3
MAX_SEARCH_ROUNDS = 3  # the first search and two more


def read_price(snippet: str) -> Money | None:
    # TODO(3b): read one unambiguous amount with its currency, as in "Rp 150.000",
    # "IDR 150,000" or "US$12.50".
    # Return None when the snippet shows several prices or a bare "$" without a clear currency.
    raise NotImplementedError("read_price")


def price_range(comparables: list[Comparable], product_type: ProductType) -> PriceRange | None:
    # TODO(3c): use relevant comparables of this product type with unique URLs, by currency.
    # Take the largest group. Fewer than MIN_COMPARABLES -> None. 3 or 4 -> lowest to highest.
    # 5 or more -> first to third quartile. Calculate with Decimal and never convert currencies.
    raise NotImplementedError("price_range")
