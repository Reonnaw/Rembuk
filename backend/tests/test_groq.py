import asyncio
import io
import json

import httpx
import pytest
from PIL import Image

from app.config import Settings
from app.llm.base import Prompt, ProviderUnavailable, RateLimited
from app.llm.budget import GPT_OSS, QWEN
from app.llm.groq import GroqProvider, strict_schema
from app.models.agents import (
    KaviOutput,
    LumiOutput,
    NaraOutput,
    PlanOutput,
    RanaOutput,
    SearchTerms,
)

OUTPUTS = [PlanOutput, LumiOutput, RanaOutput, SearchTerms, NaraOutput, KaviOutput]


def call(handler, model=QWEN, image=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            settings = Settings(_env_file=None, demo_mode=True, groq_api_key="test-key")
            prompt = Prompt("rules", "data", image)
            return await GroqProvider(settings, http).complete(
                model, prompt, SearchTerms.model_json_schema(), 150
            )

    return asyncio.run(run())


def ok(finish="stop"):
    return httpx.Response(
        200,
        json={
            "choices": [{"message": {"content": "{}"}, "finish_reason": finish}],
            "usage": {"prompt_tokens": 12, "completion_tokens": 3},
        },
    )


@pytest.mark.parametrize("output", OUTPUTS)
def test_schemas_follow_the_strict_rules(output):
    def check(node):
        assert set(node) <= {
            "type", "enum", "anyOf", "items", "$ref", "description",
            "properties", "required", "additionalProperties", "$defs",
        }
        if "properties" in node:
            assert node["required"] == list(node["properties"])
            assert node["additionalProperties"] is False
        for child in [
            *node.get("properties", {}).values(),
            *node.get("$defs", {}).values(),
            *node.get("anyOf", []),
            *([node["items"]] if "items" in node else []),
        ]:
            check(child)

    check(strict_schema(output.model_json_schema()))


def test_a_field_named_title_is_kept():
    draft = strict_schema(KaviOutput.model_json_schema())["$defs"]["ListingDraft"]
    assert "title" in draft["properties"]


def test_sends_a_small_jpeg_and_no_reasoning():
    seen = {}

    def handler(request):
        seen.update(json.loads(request.content), auth=request.headers["authorization"])
        return ok()

    picture = io.BytesIO()
    Image.new("RGB", (3000, 2000), "navy").save(picture, "PNG")
    reply = call(handler, image=picture.getvalue())

    assert (reply.text, reply.input_tokens, reply.output_tokens, reply.complete) == ("{}", 12, 3, True)
    assert seen["auth"] == "Bearer test-key"
    assert seen["reasoning_effort"] == "none"
    assert seen["max_completion_tokens"] == 150
    assert seen["temperature"] == 0.3
    text, image = seen["messages"][1]["content"]
    assert text["text"] == "data"
    assert image["image_url"]["url"].startswith("data:image/jpeg;base64,")


def test_gpt_oss_uses_its_own_reasoning_options():
    seen = {}

    def handler(request):
        seen.update(json.loads(request.content))
        return ok()

    call(handler, model=GPT_OSS)
    assert seen["reasoning_effort"] == "low"
    assert "reasoning_format" not in seen


def test_a_cut_off_reply_is_incomplete():
    assert call(lambda _: ok("length")).complete is False


@pytest.mark.parametrize(("header", "expected"), [("7.5", 7.5), ("soon", None), (None, None)])
def test_rate_limit_keeps_the_waiting_time(header, expected):
    headers = {"retry-after": header} if header else {}
    with pytest.raises(RateLimited) as caught:
        call(lambda _: httpx.Response(429, headers=headers))
    assert caught.value.retry_after_s == expected


def test_failures_are_unavailable():
    def timeout(request):
        raise httpx.ReadTimeout("slow", request=request)

    for handler in (
        timeout,
        lambda _: httpx.Response(503),
        lambda _: httpx.Response(401, json={"error": {"code": "invalid_api_key"}}),
        lambda _: httpx.Response(200, text="not json"),
    ):
        with pytest.raises(ProviderUnavailable):
            call(handler)
