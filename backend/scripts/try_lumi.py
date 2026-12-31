"""Tries the Lumi prompt on one image without the website. Uses 1 or 2 Groq requests.

Run from backend/:  .venv/bin/python -m scripts.try_lumi path/to/image.jpg "pertanyaan (opsional)"
"""

import asyncio
import sys
from pathlib import Path

import httpx

from app.config import get_settings
from app.errors import ApiError
from app.llm.base import Prompt
from app.llm.gateway import LLMGateway
from app.llm.groq import GroqProvider
from app.models.agents import LumiOutput
from app.prompts import LUMI, instructions


async def main() -> int:
    if len(sys.argv) not in (2, 3):
        print(__doc__)
        return 2
    image = Path(sys.argv[1]).expanduser().read_bytes()
    question = sys.argv[2] if len(sys.argv) == 3 else ""
    asked = f"Pertanyaan seniman yang harus dijawab: {question}"
    data = asked if question else "Analisis karya ini."
    settings = get_settings()
    async with httpx.AsyncClient() as http:
        gateway = LLMGateway(settings, GroqProvider(settings, http))
        try:
            answer = await gateway.structured(
                "lumi", Prompt(instructions(LUMI, "id"), data, image), LumiOutput
            )
        except ApiError as error:
            print(f"GAGAL: {error.code}")
            return 1
    print(f"\nLumi: {answer.message}\n")
    for name in ("medium_guess", "strengths", "weaknesses", "recommendations", "palette"):
        print(f"{name}: {getattr(answer, name)}")
    print(f"kata kunci: {answer.search_terms.id} | {answer.search_terms.en}")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
