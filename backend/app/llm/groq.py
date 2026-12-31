import asyncio
import base64
import logging

import httpx

from app.config import Settings
from app.images import make_preview
from app.llm.base import LLMReply, Prompt, ProviderUnavailable, RateLimited

log = logging.getLogger(__name__)

URL = "https://api.groq.com/openai/v1/chat/completions"
TIMEOUT_S = 45
# Low, because spelling and facts matter more here than variety.
TEMPERATURE = 0.3

# The only JSON Schema keywords we send. Limits such as maxLength or pattern are left out and
# checked by Pydantic when the reply comes back.
KEEP = ("type", "enum", "anyOf", "items", "$ref", "description")


def strict_schema(node: dict) -> dict:
    """Rewrites a Pydantic schema into the subset that Groq's strict mode accepts."""
    out = {key: node[key] for key in KEEP if key in node}
    if "const" in node:
        out["enum"] = [node["const"]]
    if "items" in out:
        out["items"] = strict_schema(out["items"])
    if "anyOf" in out:
        out["anyOf"] = [strict_schema(option) for option in out["anyOf"]]
    # The keys below are field names, not keywords, so a field called "title" is kept.
    if "properties" in node:
        out["properties"] = {name: strict_schema(s) for name, s in node["properties"].items()}
        out["required"] = list(node["properties"])
        out["additionalProperties"] = False
    if "$defs" in node:
        out["$defs"] = {name: strict_schema(s) for name, s in node["$defs"].items()}
    return out


def reasoning_options(model: str) -> dict:
    """Reasoning tokens count toward the output budget, so keep them low."""
    if model.startswith("openai/gpt-oss"):
        return {"reasoning_effort": "low", "include_reasoning": False}
    if model.startswith("qwen/"):
        return {"reasoning_effort": "none", "reasoning_format": "hidden"}
    return {}


def retry_after(response: httpx.Response) -> float | None:
    try:
        return max(0.0, float(response.headers["retry-after"]))
    except (KeyError, ValueError):
        return None


def error_code(response: httpx.Response) -> str:
    try:
        error = response.json()["error"]
        return str(error.get("code") or error.get("type") or "unknown")
    except (ValueError, KeyError, TypeError, AttributeError):
        return "unknown"


class GroqProvider:
    def __init__(self, settings: Settings, http: httpx.AsyncClient):
        self._settings = settings
        self._http = http

    async def complete(
        self, model: str, prompt: Prompt, schema: dict, max_output_tokens: int
    ) -> LLMReply:
        content: str | list[dict] = prompt.data
        if prompt.image is not None:
            small = await asyncio.to_thread(make_preview, prompt.image)
            url = "data:image/jpeg;base64," + base64.b64encode(small).decode()
            content = [
                {"type": "text", "text": prompt.data},
                {"type": "image_url", "image_url": {"url": url}},
            ]
        body = {
            "model": model,
            "messages": [
                {"role": "system", "content": prompt.instructions},
                {"role": "user", "content": content},
            ],
            "temperature": TEMPERATURE,
            "max_completion_tokens": max_output_tokens,
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": "reply",
                    "strict": True,
                    "schema": strict_schema(schema),
                },
            },
            **reasoning_options(model),
        }
        key = self._settings.groq_api_key.get_secret_value()
        try:
            response = await self._http.post(
                URL, json=body, headers={"Authorization": f"Bearer {key}"}, timeout=TIMEOUT_S
            )
        except httpx.TransportError as error:
            raise ProviderUnavailable(type(error).__name__) from None

        if response.status_code == 429:
            raise RateLimited(retry_after(response))
        if response.status_code != 200:
            code = error_code(response)
            log.warning("groq model=%s status=%s code=%s", model, response.status_code, code)
            if code == "json_validate_failed":
                return LLMReply(text="", input_tokens=0, output_tokens=0, complete=False)
            raise ProviderUnavailable(f"{response.status_code} {code}")

        try:
            reply = response.json()
            choice, usage = reply["choices"][0], reply.get("usage") or {}
            return LLMReply(
                text=choice["message"]["content"] or "",
                input_tokens=usage.get("prompt_tokens", 0),
                output_tokens=usage.get("completion_tokens", 0),
                complete=choice["finish_reason"] == "stop",
            )
        except (ValueError, KeyError, IndexError, TypeError):
            raise ProviderUnavailable("unreadable reply") from None
