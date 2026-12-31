import asyncio

import pytest

from app.config import Settings
from app.errors import ApiError
from app.llm.base import LLMReply, Prompt, ProviderUnavailable, RateLimited
from app.llm.budget import BUDGETS, GPT_OSS, QWEN
from app.llm.gateway import LLMGateway, shorten
from app.models.agents import SearchTerms

GOOD = LLMReply('{"id":["laut"],"en":["sea"]}', 100, 50, True)
WRONG = LLMReply('{"id":["laut"]}', 100, 50, True)
CUT_OFF = LLMReply('{"id":["la', 100, 150, False)


class Fake:
    """Plays a script and keeps a clock that only moves when someone sleeps."""

    def __init__(self, *script):
        self.script = list(script)
        self.calls = []
        self.now = 1000.0
        self.slept = []

    async def complete(self, model, prompt, schema, max_output_tokens):
        self.calls.append((model, prompt))
        result = self.script.pop(0) if self.script else GOOD
        if isinstance(result, Exception):
            raise result
        return result

    async def sleep(self, seconds):
        self.slept.append(seconds)
        self.now += seconds

    @property
    def models(self):
        return [model for model, _ in self.calls]

    def gateway(self):
        settings = Settings(_env_file=None, demo_mode=True, groq_api_key="test")
        return LLMGateway(settings, self, clock=lambda: self.now, sleep=self.sleep)

    def run(self, step="rana", gateway=None):
        gateway = gateway or self.gateway()
        return asyncio.run(gateway.structured(step, Prompt("rules", "data"), SearchTerms))


def fails(fake, step="rana"):
    with pytest.raises(ApiError) as caught:
        fake.run(step)
    return caught.value


def test_returns_the_validated_reply():
    fake = Fake(GOOD)
    assert fake.run().en == ["sea"]
    assert fake.models == [QWEN]


@pytest.mark.parametrize("bad", [WRONG, CUT_OFF])
def test_a_bad_reply_gets_one_correction(bad):
    fake = Fake(bad, GOOD)
    assert fake.run().id == ["laut"]
    assert "rejected" in fake.calls[1][1].instructions
    assert fails(Fake(bad, bad)).code == "invalid_output"


def test_the_correction_names_the_field():
    fake = Fake(WRONG, GOOD)
    fake.run()
    assert "en: Field required" in fake.calls[1][1].instructions


def test_a_short_limit_waits_for_the_same_model():
    fake = Fake(RateLimited(4), GOOD)
    fake.run()
    assert (fake.models, fake.slept) == ([QWEN, QWEN], [4])


def test_a_long_limit_uses_the_other_model():
    fake = Fake(RateLimited(3600), GOOD)
    fake.run()
    assert (fake.models, fake.slept) == ([QWEN, GPT_OSS], [])


def test_an_outage_is_retried_then_moves_on():
    down = ProviderUnavailable("503")
    fake = Fake(down, down, GOOD)
    fake.run()
    assert fake.models == [QWEN, QWEN, GPT_OSS]
    assert fails(Fake(down, down, down, down)).code == "llm_unavailable"


def test_lumi_never_leaves_the_vision_model():
    down = ProviderUnavailable("503")
    fake = Fake(down, down)
    assert fails(fake, "lumi").code == "image_unavailable"
    assert fake.models == [QWEN, QWEN]
    blocked = fails(Fake(RateLimited(3600)), "lumi")
    assert (blocked.code, blocked.retry_after_s) == ("image_unavailable", 3600)


def test_nara_terms_uses_the_model_of_nara():
    fake = Fake(GOOD)
    fake.run("nara_terms")
    assert fake.models == [GPT_OSS]


def test_waits_for_the_minute_window_before_calling():
    big = LLMReply(GOOD.text, 7000, 500, True)
    fake = Fake(big, big, GOOD)
    gateway = fake.gateway()
    fake.run("rana", gateway)
    fake.now += 20
    fake.run("rana", gateway)
    assert fake.models == [QWEN, GPT_OSS]
    fake.run("rana", gateway)
    assert fake.slept == [40]
    assert fake.models[-1] == QWEN


def test_only_the_data_is_shortened():
    long = shorten(Prompt("rules", "x" * 50_000), BUDGETS["rana"])
    assert long.instructions == "rules"
    assert len(long.data) < BUDGETS["rana"].input_tokens * 3
