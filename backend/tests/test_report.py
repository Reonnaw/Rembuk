import json

import httpx
import pytest
from conftest import DISCUSSION, body, messages_from, note, run
from fastapi.testclient import TestClient

from app.agents.base import SessionContext
from app.auth import AuthedUser
from app.config import Settings
from app.llm.gateway import LLMGateway
from app.main import create_app
from app.models import agents as m
from app.models.common import Money
from app.models.request import DiscussionRequest
from app.notes import market_notes, price_sentence
from app.report import StructuredReport

LUMI = m.LumiResult(
    message="Pesan Lumi.",
    summary="Perahu kecil di laut tenang.",
    subjects=["perahu", "laut", "perahu", " "],
    medium_guess=None,
    style=["datar"],
    composition=m.Composition(
        focal_point="perahu di kiri.", balance="berat ke kiri", negative_space=""
    ),
    palette=["biru"],
    visible_text=[],
    strengths=["Fokus jelas."],
    weaknesses=["Langit kosong."],
    uncertainties=[],
    recommendations=["Potong bagian atas."],
    search_terms=m.SearchTerms(id=["x"], en=["x"]),
    image_sha256="0" * 64,
)
RANA = m.RanaOutput(
    message="Pesan Rana.",
    evaluation="Suasananya sepi.",
    intention_match="partly",
    intention_reason="Warnanya masih hangat.",
    strengths=["Suasana utuh."],
    weaknesses=[],
    recommendations=["Dinginkan warna."],
)


def comparable(number, amount):
    return m.Comparable(
        id=f"c{number}",
        title=f"Toko {number}",
        url=f"https://toko.example/{number}",
        product_type="print",
        price=Money(amount=amount, currency="IDR"),
        retrieved_at="2026-12-31T00:00:00Z",
        relevant=True,
    )


def nara(ranged=True):
    return m.NaraResult(
        message="Pesan Nara.",
        audience="Penyuka laut.",
        relevant_source_ids=[],
        findings=[],
        hypotheses=["Mungkin cocok untuk kamar."],
        recommendations=["Tanya lima orang."],
        comparables=[comparable(1, "50000"), comparable(2, "70000"), comparable(3, "90000")],
        price_range=m.PriceRange(
            product_type="print",
            low=Money(amount="50000", currency="IDR"),
            high=Money(amount="90000", currency="IDR"),
            method="min_max",
            source_ids=["c1", "c2", "c3"],
        )
        if ranged
        else None,
        search_rounds=1,
        search_status="ok" if ranged else "insufficient",
    )


KAVI = m.KaviOutput(
    message="Pesan Kavi.",
    positioning="Untuk penyuka suasana sepi.",
    recommendations=["Unggah satu karya."],
    product_description="Cetakan pantai yang sepi.",
    listing_draft=None,
)
ALL = {"lumi": LUMI, "rana": RANA, "nara": nara(), "kavi": KAVI}


def build(results, language="id", mocked=(), **changes):
    request = DiscussionRequest.model_validate(body(**changes))
    session = SessionContext(
        user=AuthedUser("u"),
        request=request,
        discussion=request.discussion,
        artwork=request.artwork,
        artist_name="Ayu",
        language=language,
    )
    return StructuredReport().build(session, results, mocked)


def sections(report):
    return {s.key: s for s in report.sections}


def test_a_full_report_uses_every_section_once_in_order():
    report = build(ALL)
    assert [s.key for s in report.sections] == [
        "overview",
        "visual_analysis",
        "artistic_evaluation",
        "strengths_weaknesses",
        "improvements",
        "audience",
        "market_insights",
        "business",
        "product_description",
    ]
    assert [(r.section, r.agent, r.text) for r in report.recommendations] == [
        ("improvements", "lumi", "Potong bagian atas."),
        ("improvements", "rana", "Dinginkan warna."),
        ("audience", "nara", "Tanya lima orang."),
        ("business", "kavi", "Unggah satu karya."),
        ("product_description", "kavi", "Cetakan pantai yang sepi."),
    ]


@pytest.mark.parametrize("language", ["id", "en"])
@pytest.mark.parametrize("ranged", [True, False])
def test_prices_and_market_notes_come_from_the_shared_helpers(language, ranged):
    result = nara(ranged)
    section = sections(build({"nara": result}, language))["market_insights"]
    assert section.body == price_sentence(result, language)
    assert section.market_notes == market_notes(result, language)


def test_only_covered_sections_appear():
    assert build({}).sections == []
    assert [s.key for s in build({"rana": RANA}).sections] == [
        "artistic_evaluation",
        "strengths_weaknesses",
        "improvements",
    ]
    without_draft = KAVI.model_copy(update={"product_description": None})
    assert "product_description" not in sections(build({"kavi": without_draft}))
    silent = RANA.model_copy(update={"strengths": [], "recommendations": []})
    assert [s.key for s in build({"rana": silent}).sections] == ["artistic_evaluation"]


def test_empty_and_repeated_items_are_dropped():
    visual = sections(build({"lumi": LUMI}))["visual_analysis"]
    assert visual.body == "Titik fokus: perahu di kiri. Keseimbangan: berat ke kiri."
    assert {item.title: item.items for item in visual.lists} == {
        "Subjek": ["perahu", "laut"],
        "Gaya": ["datar"],
        "Palet warna": ["biru"],
    }


def test_code_texts_follow_the_language():
    indonesian, english = sections(build(ALL)), sections(build(ALL, "en"))
    assert [x.title for x in indonesian["strengths_weaknesses"].lists] == ["Kekuatan", "Kelemahan"]
    assert [x.title for x in english["strengths_weaknesses"].lists] == ["Strengths", "Weaknesses"]
    assert "Sebagian mendukung" in indonesian["artistic_evaluation"].lists[0].items[0]
    assert "Partly supports" in english["artistic_evaluation"].lists[0].items[0]


def test_the_overview_quotes_the_artist():
    overview = sections(build(ALL, messages=[note("Ini senja, bukan fajar.")]))["overview"]
    assert overview.body.startswith("Low Tide, 8 × 6 px.")
    assert overview.lists[-1].items == ["Ini senja, bukan fajar."]


def test_sections_built_on_mock_data_say_so():
    found = sections(build(ALL, mocked={"nara"}))
    assert "data tiruan dari Nara" in found["market_insights"].body
    assert "data tiruan dari Nara" in found["business"].body
    assert "tiruan" not in found["artistic_evaluation"].body


def test_older_discussions_use_the_reply_as_it_is():
    replies = [
        {"id": "1", "author": "rana", "body": "Lama."},
        {
            "id": "2",
            "author": "rana",
            "body": "Terbaru.",
            "market_notes": [{"kind": "hypothesis", "text": "Dugaan."}, {"kind": "unknown"}],
        },
    ]
    report = build({}, messages=replies)
    assert [(s.key, s.body) for s in report.sections] == [("artistic_evaluation", "Terbaru.")]
    assert [n.text for n in report.sections[0].market_notes] == ["Dugaan."]
    assert report.recommendations == []


def test_the_whole_service_runs_without_mocks():
    """Real agents, gateway, providers and report. Only the two outside services are faked."""
    outputs = [
        m.PlanOutput(
            reason="Semua dibutuhkan.",
            steps=[
                m.PlanStep(id=a, agent=a, task="Kerjakan.", tools=[], depends_on=[])
                for a in ("lumi", "rana", "nara", "kavi")
            ],
            product_type="print",
            product_type_quote="cetakan",
        ),
        m.LumiOutput(**LUMI.model_dump(exclude={"image_sha256"})),
        RANA,
        m.NaraOutput(
            message="Pesan Nara.",
            audience="Penyuka laut.",
            relevant_source_ids=[],
            findings=[],
            hypotheses=["Dugaan."],
            recommendations=["Tanya lima orang."],
        ),
        KAVI.model_copy(
            update={
                "listing_draft": m.ListingDraft(
                    title="Pasang", description="Pantai.", tags=["laut"], license="Pribadi."
                )
            }
        ),
        m.SearchTerms(id=["cetakan laut"], en=["sea print"]),
    ]
    by_fields = {frozenset(type(o).model_fields): o for o in outputs}
    calls = []

    def handler(request):
        calls.append(request.url.host)
        if request.url.host != "api.groq.com":
            return httpx.Response(200, json={"results": []})
        schema = json.loads(request.content)["response_format"]["json_schema"]["schema"]
        text = by_fields[frozenset(schema["properties"])].model_dump_json()
        return httpx.Response(
            200,
            json={
                "choices": [{"message": {"content": text}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 10},
            },
        )

    settings = Settings(
        _env_file=None,
        demo_mode=True,
        mock_agents="false",
        groq_api_key="test",
        tavily_api_key="test",
    )
    app = create_app(settings, transport=httpx.MockTransport(handler))
    with TestClient(app) as client:
        assert client.get("/health").json()["mocked"] == []
        found = run(client)
        assert found[-1] == {"type": "done"}, found[-1]
        proposal = next(e for e in found if e["type"] == "action_proposed")["proposal"]
        assert proposal["payload"]["is_mock"] is False
        before = len(calls)
        report = client.post(
            f"/v1/discussions/{DISCUSSION}/reports", json=body(messages=messages_from(found))
        ).json()
    assert len(calls) == before, "the report called an outside service"
    assert len(report["sections"]) == 9
    assert "tiruan" not in json.dumps(report).lower()


def test_the_report_never_calls_a_model(client, monkeypatch):
    async def refuse(*args):
        raise AssertionError("LLM call")

    run(client)
    monkeypatch.setattr(LLMGateway, "structured", refuse)
    client.app.state.report = StructuredReport()
    report = client.post(f"/v1/discussions/{DISCUSSION}/reports", json=body()).json()
    assert len(report["sections"]) == 9
    assert all("data tiruan" in s["body"].lower() for s in report["sections"])
