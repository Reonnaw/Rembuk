import httpx

from app.config import Settings
from app.llm.base import LLMReply, Prompt


class GroqProvider:
    def __init__(self, settings: Settings, http: httpx.AsyncClient):
        self._settings = settings
        self._http = http

    async def complete(
        self, model: str, prompt: Prompt, schema: dict, max_output_tokens: int
    ) -> LLMReply:
        # TODO(1a): POST https://api.groq.com/openai/v1/chat/completions
        # - response_format json_schema with strict: true. Every property must be required and
        #   additionalProperties false. Remove keywords strict mode does not list, such as pattern.
        # - Test strict mode together with an image. Groq's docs only show JSON mode for images.
        # - Send the image as a reduced base64 copy, never the signed URL.
        # - gpt-oss: reasoning_effort "low". Reasoning counts toward the output budget.
        # - 429 -> RateLimited(retry-after). Timeout (45 s) and 5xx -> ProviderUnavailable.
        # - finish_reason "length" -> complete=False.
        raise NotImplementedError("GroqProvider.complete")
