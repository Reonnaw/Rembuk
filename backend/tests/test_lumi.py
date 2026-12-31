import pytest
from conftest import body, note, run
from fastapi.testclient import TestClient

from app import prompts
from app.config import Settings
from app.llm.base import Prompt
from app.llm.budget import BUDGETS
from app.llm.gateway import LLMGateway, shorten
from app.main import create_app
from app.models.agents import Composition, LumiOutput, SearchTerms

ANSWER = LumiOutput(
    message="Pohon merah di kiri langsung menarik mata.",
    summary="Lanskap danau.",
    subjects=["pohon"],
    medium_guess=None,
    style=["ekspresif"],
    composition=Composition(focal_point="kiri", balance="dinamis", negative_space="langit"),
    palette=["merah terang"],
    visible_text=[],
    strengths=["Kontras merah dan biru"],
    weaknesses=[],
    uncertainties=[],
    recommendations=["Tenangkan area air"],
    search_terms=SearchTerms(id=["ilustrasi pohon merah"], en=["red tree illustration"]),
)


@pytest.fixture
def lumi(monkeypatch):
    """The real Lumi with a fixed LLM answer. Yields the client and the prompts it received."""
    seen = []

    async def structured(self, step, prompt, output):
        seen.append((step, prompt))
        return ANSWER

    monkeypatch.setattr(LLMGateway, "structured", structured)
    settings = Settings(
        _env_file=None,
        demo_mode=True,
        groq_api_key="test",
        mock_agents="orchestrator,rana,nara,kavi,report",
    )
    with TestClient(create_app(settings)) as client:
        yield client, seen


def test_lumi_reads_the_image_and_answers(lumi):
    client, seen = lumi
    found = run(client)
    kinds = [e["type"] for e in found if e.get("agent") == "lumi" or e.get("author") == "lumi"]
    assert kinds == ["agent_started", "tool_call", "tool_result", "message"]
    assert next(e for e in found if e.get("author") == "lumi")["body"] == ANSWER.message
    step, prompt = seen[0]
    assert step == "lumi"
    assert prompt.image is not None
    assert "Judul: Low Tide" in prompt.data
    assert "data:image" not in str(found)


def test_the_newest_note_reaches_lumi(lumi):
    client, seen = lumi
    run(client, body(messages=[note("Lihat bagian airnya", agents=["lumi"])]))
    assert seen[0][1].data.startswith("Pertanyaan seniman yang harus dijawab: Lihat bagian airnya")


def test_a_second_round_knows_the_first_answer(lumi):
    client, seen = lumi
    run(client)
    run(client, body(messages=[note("Apa kritiknya?", agents=["lumi"])]))
    assert f"Analisismu sebelumnya: {ANSWER.message}" in seen[1][1].data


def test_an_unreadable_image_is_an_honest_error(lumi):
    client, seen = lumi
    found = run(client, body(image_url="data:image/png;base64,AAAA"))
    assert found[-1]["code"] == "image_unavailable"
    assert next(e for e in found if e["type"] == "tool_result")["status"] == "error"
    assert seen == []


@pytest.mark.parametrize(
    ("step", "text"),
    [
        ("orchestrator", prompts.ORCHESTRATOR),
        ("lumi", prompts.LUMI),
        ("rana", prompts.RANA),
        ("nara_terms", prompts.NARA_TERMS),
        ("nara", prompts.NARA),
        ("kavi", prompts.KAVI),
    ],
)
def test_every_prompt_leaves_room_for_data(step, text):
    filled = prompts.instructions(text, "id")
    assert "{" not in filled
    assert len(shorten(Prompt(filled, "x" * 99_999), BUDGETS[step]).data) >= 400
