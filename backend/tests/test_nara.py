import asyncio

import httpx
import pytest
from conftest import body, note, run
from fastapi.testclient import TestClient
from test_lumi import ANSWER as LUMI_ANSWER

from app.agents.nara import Found, clean_url, is_same_product
from app.config import Settings
from app.llm.gateway import LLMGateway
from app.main import create_app
from app.models.agents import (
    Comparable,
    Finding,
    NaraOutput,
    PlanOutput,
    PlanStep,
    SearchTerms,
)
from app.models.common import Money
from app.notes import show_money
from app.pricing import price_range, read_offers, read_price
from app.search.base import SearchHit, SearchUnavailable
from app.search.tavily import TavilyProvider


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Poster laut Rp 150.000 siap kirim", "IDR 150000"),
        ("IDR 150,000", "IDR 150000"),
        ("Rp1.250.000,00", "IDR 1250000"),
        ("cuma Rp 75rb", "IDR 75000"),
        ("Art print US$12.50", "USD 12.50"),
        ("USD 1,200", "USD 1200"),
        ("€12,50", "EUR 12.50"),
        ("Rp 150.000. Ongkir Rp 20.000", "IDR 150000"),
        ("Rp 150.000 dan sekali lagi Rp150.000", "IDR 150000"),
        ("Rp 50.000 atau Rp 90.000", None),
        ("Rp 50.000 - 90.000", None),
        ("Rp 150", None),
        ("Only $20", None),
        ("AUD$ 20 tanpa harga jelas", None),
        ("tidak ada harga", None),
    ],
)
def test_reads_only_a_clear_price(text, expected):
    price = read_price(text)
    assert (str(price) if price else None) == expected


def comparable(number, amount, currency="IDR", relevant=True, url=None):
    return Comparable(
        id=f"c{number}",
        title="x",
        url=url or f"https://toko.example/{number}",
        product_type="print",
        price=Money(amount=str(amount), currency=currency),
        retrieved_at="2026-12-31T00:00:00Z",
        relevant=relevant,
    )


def test_price_range_rules():
    three = [comparable(i, a) for i, a in enumerate((100_000, 300_000, 200_000), 1)]
    found = price_range(three, "print")
    assert (found.low.amount, found.high.amount, found.method) == ("100000", "300000", "min_max")
    five = [comparable(i, a) for i, a in enumerate((100, 200, 300, 400, 9000), 1)]
    found = price_range(five, "print")
    assert (found.low.amount, found.high.amount, found.method) == ("200", "400", "quartiles")
    assert price_range(three[:2], "print") is None
    assert price_range([*three[:2], comparable(3, 20, "USD")], "print") is None
    assert price_range([*three[:2], comparable(3, 5000, relevant=False)], "print") is None
    assert price_range([*three[:2], three[0]], "print") is None


@pytest.mark.parametrize(
    ("amount", "currency", "indonesian", "english"),
    [
        ("50380", "IDR", "Rp50.380", "IDR 50,380"),
        ("1750000", "IDR", "Rp1.750.000", "IDR 1,750,000"),
        ("12.5", "USD", "US$12,50", "US$12.50"),
    ],
)
def test_money_is_written_the_local_way(amount, currency, indonesian, english):
    money = Money(amount=amount, currency=currency)
    assert show_money(money, "id") == indonesian
    assert show_money(money, "en") == english


def test_urls_and_product_words():
    assert clean_url("https://Toko.id/a/?utm_source=x&id=2#top") == "https://toko.id/a?id=2"
    assert clean_url("javascript:alert(1)") is None
    assert is_same_product("Poster laut A4", "print")
    assert not is_same_product("Printable wall art, instant download", "print")


LIST_PAGE = """
##### Filter
Rp66.000

Rp98.000

Poster Dinding Pohon Merah Lanskap A4

Rp35.000

Toko Senja Surabaya

Poster Frame Akrilik Display Custom A4

Rp120.000

[Poster Ilustrasi Danau Musim Gugur Rp27.000](https://toko.example/danau?utm_source=x)

Poster Gambar Abstrak Minimalis Kamar

Rp20.000 Rp45.000
"""


def test_a_page_with_a_list_gives_several_offers():
    offers = read_offers("Jual Poster Dinding", "Rp66.000 Rp98.000", LIST_PAGE)
    assert [(o.title, str(o.price)) for o in offers] == [
        ("Poster Dinding Pohon Merah Lanskap A4", "IDR 35000"),
        ("Poster Frame Akrilik Display Custom A4", "IDR 120000"),
        ("Poster Ilustrasi Danau Musim Gugur", "IDR 27000"),
        ("Poster Gambar Abstrak Minimalis Kamar", "IDR 20000"),
    ]
    assert offers[2].url == "https://toko.example/danau?utm_source=x"
    found = Found("print")
    page = SearchHit("Jual Poster Dinding", "https://toko.example/find", "", "now", LIST_PAGE)
    assert found.add(page) == 3
    assert found.enough
    assert found.candidates[1].url == "https://toko.example/danau"


def test_the_most_similar_come_first_and_paintings_are_left_out():
    found = Found("print", ["ilustrasi pohon merah lanskap"])
    lines = ["Poster Dinding Musik Kanye Vintage", "Rp30.000"]
    lines += ["Lukisan Dinding Pohon Merah Tekstur Asli", "Rp1.750.000"]
    lines += ["Poster Pemandangan Landscape Jepang", "Rp18.000", "Poster Pohon Merah A4", "Rp25.000"]
    found.add(SearchHit("Jual Poster", "https://toko.example/find", "", "now", "\n".join(lines)))
    titles = [c.title for c in found.comparables]
    assert set(titles[:2]) == {"Poster Pemandangan Landscape Jepang", "Poster Pohon Merah A4"}
    assert titles[2:] == ["Poster Dinding Musik Kanye Vintage"]
    assert not found.enough  # three prices, but only two show a similar subject


def test_a_dollar_sign_counts_only_when_the_page_says_usd():
    page = "Regular Price: $64.99\nSale Ends Soon\nTotal: $52.00\nCurrency : USD ($)"
    assert str(read_offers("Red Tree Art Print", "", page)[0].price) == "USD 52"
    assert read_offers("Red Tree Art Print", "", page.replace("USD", "")) == []


def tavily(handler):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            settings = Settings(_env_file=None, demo_mode=True, tavily_api_key="tvly-test")
            return await TavilyProvider(settings, http).search("poster laut", "id", 5)

    return asyncio.run(go())


def test_tavily_reads_hits_and_reports_failures():
    def ok(request):
        assert request.headers["authorization"] == "Bearer tvly-test"
        return httpx.Response(
            200, json={"results": [{"title": "T", "url": "https://a.id/1", "content": "Rp 5.000"}]}
        )

    assert tavily(ok)[0].snippet == "Rp 5.000"
    for status in (401, 429, 432, 500):
        with pytest.raises(SearchUnavailable):
            tavily(lambda _, status=status: httpx.Response(status))


def hits(*numbers):
    return [
        SearchHit(f"Poster pohon {n}", f"https://toko.example/{n}", f"Rp {n}0.000", "2026-12-31")
        for n in numbers
    ]


@pytest.fixture
def market(monkeypatch):
    """Real Nara with fixed LLM answers and a scripted search."""
    seen, queries = [], []
    script: list = []
    plan = PlanOutput(
        reason="Butuh pasar.",
        steps=[
            PlanStep(id=a, agent=a, task=f"Tugas {a}.", tools=[], depends_on=[])
            for a in ("lumi", "nara")
        ],
        product_type="print",
        product_type_quote="cetakan",
    )
    answers = {
        "orchestrator": plan,
        "lumi": LUMI_ANSWER,
        "nara_terms": SearchTerms(id=["poster danau"], en=["lake poster"]),
        "nara": NaraOutput(
            message="Pembelinya penyuka lanskap.",
            audience="Penghuni kos yang menghias kamar.",
            relevant_source_ids=["c1", "c2", "c3", "c99"],
            findings=[Finding(text="Poster lanskap dijual daring.", source_id="c1")],
            hypotheses=["Ukuran A4 lebih mudah laku."],
            recommendations=["Tawarkan ke tiga teman."],
        ),
    }

    async def structured(self, step, prompt, output):
        seen.append((step, prompt))
        return answers[step]

    async def search(self, query, language, max_results):
        queries.append(query)
        result = script.pop(0) if script else []
        if isinstance(result, Exception):
            raise result
        return result

    monkeypatch.setattr(LLMGateway, "structured", structured)
    monkeypatch.setattr(TavilyProvider, "search", search)
    settings = Settings(
        _env_file=None,
        demo_mode=True,
        groq_api_key="test",
        tavily_api_key="test",
        mock_agents="rana,kavi,report",
    )
    with TestClient(create_app(settings)) as client:
        client.answers = answers
        yield client, script, seen, queries


def tools(found, name):
    return [e for e in found if e["type"] == "tool_result" and e["tool"] == name]


def said(found):
    return next(e for e in found if e.get("author") == "nara")


def test_stops_after_one_round_when_there_is_enough(market):
    client, script, seen, queries = market
    script += [hits(1, 2), hits(3)]
    found = run(client)
    assert queries == [
        "jual poster dinding ilustrasi pohon merah harga",
        "red tree illustration art print price USD",
    ]
    assert "nara_terms" not in [step for step, _ in seen]
    message = said(found)
    assert "Rp10.000 sampai Rp30.000" in message["body"]
    assert {n["source_url"] for n in message["market_notes"] if n["kind"] == "retrieved"} == {
        f"https://toko.example/{n}" for n in (1, 2, 3)
    }
    assert tools(found, "price_calculator")[0]["status"] == "ok"


def test_searches_again_with_new_words(market):
    client, script, seen, queries = market
    script += [hits(1), [], hits(2), hits(3)]
    found = run(client)
    assert len(queries) == 4
    assert "poster danau" in queries[2]
    assert [e["status"] for e in tools(found, "web_search")] == ["ok", "empty", "ok", "ok"]
    terms = next(prompt for step, prompt in seen if step == "nara_terms")
    assert "ilustrasi pohon merah" in terms.data


def test_gives_no_range_after_three_poor_rounds(market):
    client, script, _, queries = market
    script += [hits(1)]
    found = run(client)
    assert len(tools(found, "web_search")) == 6
    assert len(queries) == 4  # the repeated words of the last round came from the cache
    assert "kurang dari 3" in said(found)["body"]
    assert tools(found, "price_calculator")[0]["status"] == "empty"


def test_a_failed_search_is_said_honestly(market):
    client, script, _, queries = market
    script += [SearchUnavailable("432")]
    found = run(client)
    assert len(queries) == 1
    assert "Pencarian web gagal" in said(found)["body"]
    assert found[-1]["type"] == "done"


def test_the_model_sees_no_calculated_price(market):
    client, script, seen, _ = market
    script += [hits(1, 2, 3)]
    run(client)
    prompt = next(prompt for step, prompt in seen if step == "nara")
    assert '"source_id": "c1"' in prompt.data
    assert "IDR" not in prompt.data


def test_invented_facts_never_get_a_source_link(market):
    client, script, seen, _ = market
    script += [hits(1, 2, 3)]
    fixed = NaraOutput(
        message="Pembelinya penyuka lanskap.",
        audience="Penghuni kos.",
        relevant_source_ids=["c1", "c2", "c3"],
        findings=[
            Finding(text="Tarif rata-rata $20-$40 per jam.", source_id="c1"),
            Finding(text="Dijual 500 lembar per bulan.", source_id="c2"),
            Finding(text="Produknya poster.", source_id="c3"),
            Finding(text="Tanpa sumber.", source_id="c99"),
        ],
        hypotheses=["Bisa dijual $15-$30.", "Pembeli suka cerita."],
        recommendations=[],
    )
    client.answers["nara"] = fixed
    texts = [n["text"] for n in said(run(client))["market_notes"]]
    assert "Produknya poster." in texts and "Pembeli suka cerita." in texts
    assert not any(w in " ".join(texts) for w in ("per jam", "500 lembar", "Tanpa sumber", "$15"))


def test_articles_about_prices_are_not_offers():
    found = Found("commission")
    title = "How Much to Charge for an Art Commission"
    assert found.add(SearchHit(title, "https://a.example/1", "Art commission US$54.95", "now")) == 0


def test_a_follow_up_reuses_what_was_found(market):
    client, script, _, queries = market
    script += [hits(1, 2, 3)]
    run(client)
    count = len(queries)
    found = run(client, body(messages=[note("Siapa pembelinya?", agents=["nara"])]))
    assert len(queries) == count
    assert "Rp10.000" in said(found)["body"]


def test_the_same_query_comes_from_the_cache(market):
    client, script, _, queries = market
    script += [hits(1, 2, 3)]
    run(client)
    count = len(queries)
    other = body()
    other["discussion"]["id"] = "55555555-5555-5555-5555-555555555555"
    response = client.post(f"/v1/discussions/{other['discussion']['id']}/runs", json=other)
    assert '"cached":true' in response.text
    assert len(queries) == count
