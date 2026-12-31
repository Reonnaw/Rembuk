"""The NDJSON contract in docs/api-contract.md."""

import asyncio
import json

import pytest
from conftest import DISCUSSION, body, messages_from, note, run

from app.errors import ApiError
from app.models.events import EVENT

AGENTS = ["lumi", "rana", "nara", "kavi"]


def types(found):
    return [e["type"] for e in found]


def authors(found):
    return [e["author"] for e in found if e["type"] == "message"]


def test_full_session_follows_the_contract(client):
    found = run(client)
    for event in found:
        EVENT.validate_python(event)
    assert found[0]["type"] == "plan"
    assert found[0]["agents"] == AGENTS
    assert [s["agent"] for s in found[0]["steps"]] == AGENTS
    assert types(found)[-1] == "done"
    assert types(found).count("done") == 1
    assert authors(found) == [*AGENTS, "orchestrator"]
    for agent in AGENTS:
        started = found.index({"type": "agent_started", "agent": agent})
        answered = next(i for i, e in enumerate(found) if e.get("author") == agent)
        assert started < answered


def test_old_fields_keep_their_names(client):
    found = {e["type"]: e for e in run(client)}
    assert {"agents", "reason"} <= found["plan"].keys()
    assert found["agent_started"].keys() == {"type", "agent"}
    assert found["message"].keys() == {"type", "author", "body", "market_notes"}
    assert found["done"] == {"type": "done"}


def test_every_tool_result_answers_a_call(client):
    found = run(client)
    calls = [e["call_id"] for e in found if e["type"] == "tool_call"]
    results = [e["call_id"] for e in found if e["type"] == "tool_result"]
    assert calls and calls == results


def test_events_never_contain_the_image_link(client):
    assert "base64" not in json.dumps(run(client))


@pytest.mark.parametrize(("language", "label"), [(None, "[DATA TIRUAN]"), ("en", "[MOCK DATA]")])
def test_mock_data_is_labelled_in_the_language_of_the_discussion(client, language, label):
    found = run(client, language=language)
    said = [e["body"] for e in found if e["type"] == "message" and e["author"] != "orchestrator"]
    assert all(text.startswith(label) for text in said)
    proposal = next(e for e in found if e["type"] == "action_proposed")["proposal"]
    assert proposal["payload"]["is_mock"] is True
    assert proposal["payload"]["title"].startswith(label)
    assert proposal["payload"]["price"] is None


def test_prices_are_asking_prices_with_sources(client):
    nara = next(e for e in run(client) if e.get("author") == "nara")
    assert "harga penawaran" in nara["body"].lower()
    assert "bukan harga terjual" in nara["body"].lower()
    priced = [n for n in nara["market_notes"] if n["text"].startswith("Harga penawaran")]
    assert len(priced) == 3
    assert all(n["source_url"].startswith("https://") and n["retrieved_at"] for n in priced)


def test_unclear_product_type_is_asked_and_then_continued(client):
    unclear = {"desired_outcome": "Menjual karya ini."}
    first = run(client, discussion=unclear)
    assert first[0]["agents"] == ["lumi", "rana"]
    assert authors(first) == ["lumi", "rana", "orchestrator"]
    assert "unduhan digital" in first[-2]["body"]
    assert "action_proposed" not in types(first)

    answer = [*messages_from(first), note("Sebagai stiker.")]
    second = run(client, discussion=unclear, messages=answer)
    assert {"nara", "kavi"} <= set(second[0]["agents"])
    proposal = next(e for e in second if e["type"] == "action_proposed")["proposal"]
    assert proposal["payload"]["product_type"] == "sticker"


def test_requested_agents_are_the_only_ones_called(client):
    first = run(client)
    follow_up = [*messages_from(first), note("Bagaimana warnanya?", agents=["rana"])]
    second = run(client, messages=follow_up)
    assert second[0]["agents"] == ["rana"]
    assert authors(second) == ["rana", "orchestrator"]


def test_continued_run_skips_and_replays_without_calling_agents_again(client, team, monkeypatch):
    calls = []
    for name in ("lumi", "rana"):
        agent = team.agents[name]

        async def counted(context, original=agent.run, name=name):
            calls.append(name)
            return await original(context)

        monkeypatch.setattr(agent, "run", counted)

    async def fail(context):
        raise ApiError("llm_unavailable", retry_after_s=60)

    working = team.agents["nara"].run
    monkeypatch.setattr(team.agents["nara"], "run", fail)
    first = run(client)
    assert types(first)[-1] == "error"
    assert "done" not in types(first)
    assert first[-1]["code"] == "llm_unavailable"
    assert first[-1]["retryable"] is True
    assert first[-1]["retry_after_s"] == 60

    monkeypatch.setattr(team.agents["nara"], "run", working)
    # The website saved Lumi's reply, but the connection dropped before Rana's.
    saved = [m for m in messages_from(first) if m["author"] == "lumi"]
    second = run(client, messages=saved)
    assert authors(second) == ["rana", "nara", "kavi", "orchestrator"]
    assert calls == ["lumi", "rana"]


def test_unreadable_image_is_an_honest_error(client):
    found = run(client, image_url="data:image/png;base64,AAAA")
    assert types(found) == ["plan", "agent_started", "error"]
    assert found[-1]["code"] == "image_unavailable"


def test_unexpected_errors_do_not_leak_details(client, team, monkeypatch, caplog):
    async def explode(context):
        raise RuntimeError("secret-value https://signed.example/token")

    monkeypatch.setattr(team.agents["rana"], "run", explode)
    found = run(client)
    assert found[-1]["code"] == "internal_error"
    assert "secret-value" not in json.dumps(found) + caplog.text


def _runner(client, **changes):
    runner = client.app.state.runner
    for name, value in changes.items():
        setattr(runner, name, value)
    return runner


def _slow(seconds):
    async def slow(context):
        await asyncio.sleep(seconds)
        raise ApiError("llm_unavailable")

    return slow


def test_waiting_sends_blank_lines(client, team, monkeypatch):
    monkeypatch.setattr(team.agents["lumi"], "run", _slow(0.1))
    _runner(client, _heartbeat_s=0.02)
    response = client.post(f"/v1/discussions/{DISCUSSION}/runs", json=body())
    assert "\n\n" in response.text


def test_run_stops_at_the_time_limit(client, team, monkeypatch):
    monkeypatch.setattr(team.agents["lumi"], "run", _slow(5))
    _runner(client, _timeout_s=0.05)
    assert run(client)[-1]["code"] == "run_timeout"


def test_second_run_is_refused_until_the_first_has_stopped(client):
    runner = _runner(client)
    runner._active.add(DISCUSSION)
    response = client.post(f"/v1/discussions/{DISCUSSION}/runs", json=body(language="en"))
    assert response.status_code == 409
    assert response.json()["code"] == "run_in_progress"
    assert "still working" in response.json()["detail"]
    runner._active.clear()
    run(client)
    assert not runner.is_active(DISCUSSION)


def test_report_has_the_shape_the_website_reads(client):
    run(client)
    response = client.post(f"/v1/discussions/{DISCUSSION}/reports", json=body())
    assert response.status_code == 200
    report = response.json()
    assert [s["key"] for s in report["sections"]][:2] == ["overview", "visual_analysis"]
    assert all(s["body"].startswith("[DATA TIRUAN]") for s in report["sections"])
    assert {r["agent"] for r in report["recommendations"]} == set(AGENTS)
