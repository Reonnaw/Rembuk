"""Mixing real and mock agents with MOCK_AGENTS."""

import pytest
from conftest import DISCUSSION, body, run
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.agents.lumi import Lumi
from app.agents.mock import MockLumi, MockRana
from app.config import PARTS, Settings
from app.main import create_app

LABEL = "[DATA TIRUAN]"


def settings(mock_agents, **changes):
    values = {"demo_mode": True, "groq_api_key": "test", **changes}
    return Settings(_env_file=None, mock_agents=mock_agents, **values)


def without(*real):
    return ",".join(part for part in PARTS if part not in real)


def unlabelled(mock):
    """Stands in for a real agent: same shape, no label."""

    async def go(self, context):
        result = await mock(0).run(context)
        return result.model_copy(update={"message": "Jawaban asli."})

    return go


def said(found):
    return {e["author"]: e["body"] for e in found if e["type"] == "message"}


@pytest.mark.parametrize(
    ("value", "mocked"),
    [
        ("true", set(PARTS)),
        ("rana, Kavi ,nara", {"rana", "kavi", "nara"}),
        ("false", set()),
    ],
)
def test_values(value, mocked):
    assert settings(value, tavily_api_key="test").mocked == mocked


@pytest.mark.parametrize("value", ["", "lumy", "lumi,true", "1"])
def test_unknown_values_are_refused(value):
    with pytest.raises(ValidationError, match="MOCK_AGENTS"):
        settings(value)


def test_real_agents_need_their_keys():
    with pytest.raises(ValidationError, match="GROQ_API_KEY"):
        settings(without("lumi"), groq_api_key="")
    with pytest.raises(ValidationError, match="TAVILY_API_KEY"):
        settings(without("nara"))
    settings("true", groq_api_key="")


def test_only_the_named_agents_are_mocks():
    with TestClient(create_app(settings(without("lumi")))) as client:
        team = client.app.state.runner._team
        assert isinstance(team.agents["lumi"], Lumi)
        assert team.planner.model == "mock"
        assert all(team.agents[name].model == "mock" for name in ("rana", "nara", "kavi"))
        assert client.get("/health").json()["mocked"] == sorted(set(PARTS) - {"lumi"})


def test_real_lumi_with_mock_agents_keeps_every_label(monkeypatch):
    monkeypatch.setattr(Lumi, "run", unlabelled(MockLumi))
    with TestClient(create_app(settings(without("lumi")))) as client:
        found = run(client)
    texts = said(found)
    assert texts["lumi"] == "Jawaban asli."
    assert all(texts[name].startswith(LABEL) for name in ("rana", "nara", "kavi"))
    proposal = next(e for e in found if e["type"] == "action_proposed")["proposal"]
    assert proposal["payload"]["is_mock"] is True


def test_a_real_agent_that_read_mock_data_says_so(monkeypatch):
    from app.agents.rana import Rana

    monkeypatch.setattr(Rana, "run", unlabelled(MockRana))
    with TestClient(create_app(settings(without("rana")))) as client:
        rana = said(run(client))["rana"]
    assert rana.startswith("Jawaban asli.")
    assert "data tiruan dari Lumi" in rana


def test_an_unfinished_agent_fails_honestly_and_names_itself_in_the_log(monkeypatch, caplog):
    async def unfinished(self, context):
        raise NotImplementedError("Lumi.run")

    monkeypatch.setattr(Lumi, "run", unfinished)
    with TestClient(create_app(settings(without("lumi", "report")))) as client:
        assert run(client)[-1]["code"] == "internal_error"
        report = client.post(f"/v1/discussions/{DISCUSSION}/reports", json=body())
    assert report.json()["code"] == "internal_error"
    assert "Lumi.run" in caplog.text
    assert "StructuredReport.build" in caplog.text
