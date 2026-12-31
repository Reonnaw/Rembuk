import pytest
from conftest import body, note, run
from fastapi.testclient import TestClient

from app.config import Settings
from app.llm.gateway import LLMGateway
from app.main import create_app
from app.models.agents import KaviOutput, ListingDraft
from app.pricing import mentions_money

DRAFT = ListingDraft(
    title="Low Tide",
    description="Pantai yang ditinggalkan.",
    tags=["pantai", "sepi"],
    license="Hanya untuk pemakaian pribadi.",
)


def answer(message="Mulai dari cetakan kecil.", draft=DRAFT):
    return KaviOutput(
        message=message,
        positioning="Untuk penyuka suasana sepi.",
        recommendations=["Unggah satu karya."],
        product_description="Pantai yang ditinggalkan.",
        listing_draft=draft,
    )


@pytest.fixture
def kavi(monkeypatch):
    seen, script = [], []

    async def structured(self, step, prompt, output):
        seen.append(prompt)
        return script.pop(0) if script else answer()

    monkeypatch.setattr(LLMGateway, "structured", structured)
    settings = Settings(
        _env_file=None,
        demo_mode=True,
        groq_api_key="test",
        mock_agents="orchestrator,lumi,rana,nara,report",
    )
    with TestClient(create_app(settings)) as client:
        yield client, script, seen


def proposal(found):
    return next((e["proposal"] for e in found if e["type"] == "action_proposed"), None)


def test_a_draft_becomes_a_proposal_that_waits_for_the_artist(kavi):
    client, _, seen = kavi
    found = run(client)
    offered = proposal(found)
    assert offered["status"] == "proposed"
    assert offered["payload"]["title"] == "Low Tide"
    assert offered["payload"]["price"] is None and offered["payload"]["contact"] is None
    assert "Buat listing_draft: ya" in seen[0].data
    assert "100000" not in seen[0].data


def test_an_amount_of_money_is_sent_back_once(kavi):
    client, script, seen = kavi
    script += [answer("Jual seharga Rp 150.000."), answer()]
    assert run(client)[-1]["type"] == "done"
    assert "ditolak" in seen[1].instructions
    client, script, _ = kavi
    script += [answer("Sekitar 150 ribu."), answer("Rp 150.000")]
    other = body(messages=[note("Lagi?", agents=["kavi"])])
    assert run(client, other)[-1]["code"] == "invalid_output"


def test_a_missing_draft_is_asked_for_again(kavi):
    client, script, seen = kavi
    script += [answer(draft=None), answer()]
    assert proposal(run(client))
    assert len(seen) == 2


def test_no_listing_for_other_goals_unless_asked(kavi):
    client, _, seen = kavi
    goal = {"objective": "creative_development"}
    assert proposal(run(client, body(discussion=goal))) is None
    assert "Buat listing_draft: tidak" in seen[0].data


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Rp 50.000", True),
        ("sekitar 50 ribu", True),
        ("US$12", True),
        ("Cetak ukuran A4 sebanyak 20 lembar dalam 2 minggu", False),
        ("Buat 3 versi dan tanya 10 teman", False),
    ],
)
def test_notices_money(text, expected):
    assert mentions_money(text) is expected
