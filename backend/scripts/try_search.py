"""Shows which search results Nara can use. Uses 2 Tavily credits and no Groq quota.

Run from backend/:  .venv/bin/python -m scripts.try_search print "poster laut" "sea poster"
Product types: digital_download, print, sticker, merchandise, commission
"""

import asyncio
import json
import sys
from dataclasses import asdict
from pathlib import Path

import httpx

from app.agents.nara import QUERIES, Found
from app.config import get_settings
from app.pricing import MIN_COMPARABLES, read_offers
from app.search.base import SearchUnavailable
from app.search.tavily import TavilyProvider

RAW = Path.home() / "Downloads" / "rembuk-pencarian.json"


async def main() -> int:
    if len(sys.argv) != 4 or sys.argv[1] not in QUERIES:
        print(__doc__)
        return 2
    product_type = sys.argv[1]
    found = Found(product_type, sys.argv[2:4])
    raw: list[dict] = []
    async with httpx.AsyncClient() as http:
        provider = TavilyProvider(get_settings(), http)
        for language, phrase in (("id", sys.argv[2]), ("en", sys.argv[3])):
            query = QUERIES[product_type][language].format(phrase)
            print(f"\n{query}")
            try:
                hits = await provider.search(query, language, 10)
            except SearchUnavailable as error:
                print(f"GAGAL: {error}")
                return 1
            for hit in hits:
                raw.append(asdict(hit))
                before = len(found.candidates)
                used = found.add(hit)
                offers = len(read_offers(hit.title, hit.snippet, hit.text))
                mark = "PAKAI" if used else "lewat"
                print(f"  {mark}  {used} dari {offers} harga  {hit.title[:60]}  {hit.url}")
                for c in found.candidates[before:]:
                    print(f"           {c.price}  {c.title[:80]}")
    RAW.write_text(json.dumps(raw, ensure_ascii=False, indent=1))
    print(f"\nHasil mentah: {RAW}")
    print("\nYang dikirim ke Nara, dari yang paling mirip:")
    for c in found.comparables:
        print(f"  {c.price}  {c.title[:80]}")
    print(f"\nPembanding: {len(found.comparables)}. Cukup ({MIN_COMPARABLES}): {found.enough}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
