import pytest
from conftest import body, note, run
from fastapi.testclient import TestClient
from test_lumi import ANSWER as LUMI_ANSWER

from app.config import Settings
from app.errors import ApiError
from app.llm.gateway import LLMGateway
from app.main import create_app
from app.models.agents import PlanOutput, PlanStep, RanaOutput

RANA_ANSWER = RanaOutput(
    message="Lumi, menurutku langit yang mendadak itu justru terasa sepi.",
    evaluation="Suasananya mendukung niat.",
    intention_match="supports",
    intention_reason="Tidak ada manusia di dalamnya.",
    strengths=["Suasana sepi"],
    weaknesses=["Merahnya terlalu ramai"],
    recommendations=["Redupkan merah di tepi kiri"],
)


def plan(*agents, product_type=None, quote=None):
    return PlanOutput(
        reason="Butuh kritik.",
        steps=[
            PlanStep(id=a, agent=a, task=f"Tugas {a}.", tools=[], depends_on=[]) for a in agents
        ],
        product_type=product_type,
        product_type_quote=quote,
    )


@pytest.fixture
def room(monkeypatch):
    """Real Orchestrator, Lumi and Rana with fixed LLM answers."""
    seen = []
    answers = {
        "orchestrator": plan("lumi", "rana"),
        "lumi": LUMI_ANSWER,
        "rana": RANA_ANSWER,
    }

    async def structured(self, step, prompt, output):
        seen.append((step, prompt))
        if isinstance(answers[step], Exception):
            raise answers[step]
        return answers[step]

    monkeypatch.setattr(LLMGateway, "structured", structured)
    settings = Settings(
        _env_file=None, demo_mode=True, groq_api_key="test", mock_agents="nara,kavi,report"
    )
    with TestClient(create_app(settings)) as client:
        yield client, seen, answers


def evaluation(**changes):
    return body(discussion={"objective": "artwork_evaluation"}, **changes)


def test_the_plan_reaches_the_website_and_the_agents(room):
    client, seen, _ = room
    found = run(client, evaluation())
    assert found[0]["reason"] == "Butuh kritik."
    assert [s["agent"] for s in found[0]["steps"]] == ["lumi", "rana"]
    assert [step for step, _ in seen] == ["orchestrator", "lumi", "rana"]
    assert "Tugas rana." in seen[2][1].data


def test_rana_gets_lumis_findings_but_never_the_image(room):
    client, seen, _ = room
    found = run(client, evaluation())
    prompt = seen[2][1]
    assert prompt.image is None
    assert "Kesepian, bukan ketenangan." in prompt.data
    assert "Kontras merah dan biru" in prompt.data
    assert "image_sha256" not in prompt.data
    assert next(e for e in found if e.get("author") == "rana")["body"] == RANA_ANSWER.message


def test_a_follow_up_carries_the_question_and_the_earlier_answer(room):
    client, seen, answers = room
    run(client, evaluation())
    seen.clear()
    answers["orchestrator"] = plan("rana")
    run(client, evaluation(messages=[note("Apakah terasa sepi?")]))
    assert [step for step, _ in seen] == ["orchestrator", "rana"]
    assert "Catatan terakhir seniman: Apakah terasa sepi?" in seen[0][1].data
    assert "lumi" in seen[0][1].data.splitlines()[-1]
    assert seen[1][1].data.startswith("Pertanyaan seniman yang harus dijawab: Apakah terasa sepi?")
    assert f"Jawabanmu sebelumnya: {RANA_ANSWER.message}" in seen[1][1].data


@pytest.mark.parametrize("bad", [ApiError("invalid_output"), plan()])
def test_an_unusable_plan_falls_back_to_the_standard_one(room, bad):
    client, _, answers = room
    answers["orchestrator"] = bad
    found = run(client, evaluation())
    assert [s["agent"] for s in found[0]["steps"]] == ["lumi", "rana"]
    assert found[-1]["type"] == "done"


def test_an_outage_is_reported(room):
    client, _, answers = room
    answers["orchestrator"] = ApiError("llm_unavailable")
    assert run(client, evaluation())[-1]["code"] == "llm_unavailable"


def test_an_invented_product_type_is_dropped(room):
    client, _, answers = room
    answers["orchestrator"] = plan("lumi", "nara", product_type="sticker", quote="stiker")
    found = run(client, body())
    assert "nara" not in [s["agent"] for s in found[0]["steps"]]
