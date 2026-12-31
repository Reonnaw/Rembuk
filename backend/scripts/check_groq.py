"""Checks the Groq key and both models. Uses 2 requests of the daily quota.

Run from backend/:  .venv/bin/python -m scripts.check_groq path/to/image.jpg
"""

import asyncio
import sys
import time
from pathlib import Path

import httpx
from pydantic import ValidationError

from app.config import get_settings
from app.llm.base import Prompt, ProviderUnavailable, RateLimited
from app.llm.budget import GPT_OSS, QWEN
from app.llm.groq import GroqProvider
from app.models.agents import LumiOutput, SearchTerms


async def check(provider, name, model, prompt, output, limit) -> bool:
    started = time.perf_counter()
    try:
        reply = await provider.complete(model, prompt, output.model_json_schema(), limit)
    except RateLimited as error:
        print(f"GAGAL {name}: kuota penuh, coba lagi dalam {error.retry_after_s} detik")
        return False
    except ProviderUnavailable as error:
        print(f"GAGAL {name}: {error}")
        return False
    seconds = time.perf_counter() - started
    usage = f"{seconds:.1f} detik, token masuk {reply.input_tokens}, keluar {reply.output_tokens}"
    try:
        output.model_validate_json(reply.text)
    except ValidationError as error:
        reason = "jawaban terpotong" if not reply.complete else f"{error.error_count()} field salah"
        print(f"GAGAL {name}: {reason} ({usage})")
        return False
    print(f"OK    {name} ({usage})")
    print(reply.text)
    return True


async def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    image = Path(sys.argv[1]).expanduser().read_bytes()
    text = Prompt("Tulis 3 kata kunci pencarian per bahasa.", "Ilustrasi laut, print A4")
    picture = Prompt("Deskripsikan karya ini dengan singkat dalam bahasa Indonesia.", "Karya:", image)
    async with httpx.AsyncClient() as http:
        provider = GroqProvider(get_settings(), http)
        results = [
            await check(provider, "gpt-oss + JSON", GPT_OSS, text, SearchTerms, 400),
            await check(provider, "qwen + gambar + JSON", QWEN, picture, LumiOutput, 1200),
        ]
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
