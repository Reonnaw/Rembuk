import re
import time

import httpx
import jwt
import pytest
from conftest import ARTWORK, DISCUSSION, body, png
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.i18n import TEXTS
from app.images import is_own_image_url, make_preview
from app.llm.budget import (
    BUDGETS,
    DEFAULT_MODELS,
    TOKENS_PER_MINUTE,
    session_steps,
    simulate,
)
from app.main import create_app

URL = "https://project.supabase.co"
USER = "11111111-1111-1111-1111-111111111111"
OTHER = "22222222-2222-2222-2222-222222222222"
SECRET = "sb_secret_test"
KEY = ec.generate_private_key(ec.SECP256R1())


def supabase_settings(**changes):
    values = {
        "supabase_url": URL,
        "supabase_publishable_key": "sb_publishable_test",
        "supabase_secret_key": SECRET,
        **changes,
    }
    return Settings(_env_file=None, **values)


def token(key=KEY, kid="k1", **changes):
    claims = {
        "sub": USER,
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 60,
        **changes,
    }
    return jwt.encode(claims, key, algorithm="ES256", headers={"kid": kid})


def fake_supabase(seen, language="en"):
    """Answers like PostgREST with Row Level Security: other people's rows are simply absent."""

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path.endswith("jwks.json"):
            jwk = jwt.algorithms.ECAlgorithm.to_jwk(KEY.public_key(), as_dict=True)
            return httpx.Response(200, json={"keys": [{**jwk, "kid": "k1", "alg": "ES256"}]})
        bearer = request.headers.get("authorization", "").removeprefix("Bearer ")
        owner = bearer and jwt.decode(bearer, options={"verify_signature": False})["sub"] == USER
        if path == "/rest/v1/discussions":
            # Not the objective in the request: the stored row has to win.
            row = {
                **body()["discussion"],
                "language": language,
                "objective": "artwork_evaluation",
            }
            return httpx.Response(200, json=[row] if owner else [])
        if path == "/rest/v1/artworks":
            row = {**body()["artwork"], "image_path": f"{USER}/{ARTWORK}"}
            return httpx.Response(200, json=[row] if owner else [])
        if path == "/rest/v1/users":
            return httpx.Response(200, json=[{"id": USER, "display_name": "Ayu"}])
        if path.startswith("/storage/v1/object/sign/"):
            return httpx.Response(200, content=png())
        if request.method == "GET":
            return httpx.Response(200, json=[])
        return httpx.Response(201)

    return httpx.MockTransport(handle)


@pytest.fixture
def seen():
    return []


@pytest.fixture
def supabase(seen, team):
    app = create_app(supabase_settings(), transport=fake_supabase(seen), team=team)
    with TestClient(app) as client:
        yield client


def start(client, authorization=None, **changes):
    headers = {"Authorization": authorization} if authorization else {}
    return client.post(f"/v1/discussions/{DISCUSSION}/runs", json=body(**changes), headers=headers)


def test_health_needs_no_token_and_no_other_service(supabase, seen):
    response = supabase.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.json() == {
        "status": "ready",
        "service": "rembuk-backend",
        "mock_agents": True,
        "mocked": ["kavi", "lumi", "nara", "orchestrator", "rana", "report"],
    }
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert seen == []


@pytest.mark.parametrize(
    "authorization",
    [
        None,
        "Bearer nonsense",
        f"Bearer {token(exp=1)}",
        f"Bearer {token(aud='anon')}",
        f"Bearer {token(iss='https://evil.example/auth/v1')}",
        f"Bearer {token(key=ec.generate_private_key(ec.SECP256R1()))}",
        f"Bearer {token(kid='unknown')}",
        "Bearer " + jwt.encode({"sub": USER}, "x" * 32, algorithm="HS256", headers={"kid": "k1"}),
    ],
)
def test_bad_tokens_are_refused(supabase, authorization):
    response = start(supabase, authorization)
    assert response.status_code == 401
    assert response.json()["code"] == "unauthorized"
    assert response.json()["detail"] == TEXTS["unauthorized"]["id"]


def test_errors_carry_cors_headers_and_the_requested_language(supabase):
    response = supabase.post(
        f"/v1/discussions/{DISCUSSION}/runs",
        json=body(language="en"),
        headers={"Origin": "http://localhost:3000"},
    )
    assert response.json()["detail"] == TEXTS["unauthorized"]["en"]
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_someone_elses_discussion_is_not_found_whatever_the_body_claims(supabase):
    response = start(supabase, f"Bearer {token(sub=OTHER)}", discussion={"user_id": OTHER})
    assert response.status_code == 404


def test_path_and_body_must_name_the_same_discussion(supabase):
    response = start(supabase, f"Bearer {token()}", discussion={"id": ARTWORK})
    assert response.status_code == 422


def test_stored_language_wins_and_only_own_image_links_are_opened(supabase, seen):
    response = start(
        supabase, f"Bearer {token()}", language="id", image_url="https://169.254.169.254/x"
    )
    assert "[MOCK DATA]" in response.text
    assert '"code":"image_unavailable"' in response.text
    assert all(r.url.host == "project.supabase.co" for r in seen)


def test_results_are_saved_for_the_verified_user_only(supabase, seen):
    link = f"{URL}/storage/v1/object/sign/artworks/{USER}/{ARTWORK}?token=t"
    response = start(supabase, f"Bearer {token()}", image_url=link)
    assert '"type":"done"' in response.text
    ours = [r for r in seen if r.url.path == "/rest/v1/agent_results"]
    assert ours
    for request in ours:
        assert request.headers["apikey"] == SECRET
        assert "authorization" not in request.headers
        if request.method == "GET":
            assert request.url.params["user_id"] == f"eq.{USER}"
        else:
            assert f'"user_id":"{USER}"' in request.content.decode()
    others = [r for r in seen if r not in ours]
    assert all(r.headers.get("apikey") != SECRET for r in others)


def test_invalid_and_oversized_requests(client):
    response = client.post(f"/v1/discussions/{DISCUSSION}/runs", json={"language": "en"})
    assert response.status_code == 422
    assert response.json()["detail"] == TEXTS["invalid_request"]["en"]
    big = client.post(f"/v1/discussions/{DISCUSSION}/runs", content=b"x" * (15 * 1024 * 1024 + 1))
    assert big.status_code == 413


def test_image_links():
    path = f"{USER}/{ARTWORK}"
    good = f"{URL}/storage/v1/object/sign/artworks/{path}?token=t"
    assert is_own_image_url(good, URL, path)
    for bad in (
        good.replace("https", "http"),
        good.replace("project.supabase.co", "project.supabase.co.evil.example"),
        good.replace("project.supabase.co", "project.supabase.co@evil.example"),
        good.replace(USER, OTHER),
        good.replace("/sign/", "/public/"),
        "data:image/png;base64,AAAA",
        "https://[",
    ):
        assert not is_own_image_url(bad, URL, path)


def test_preview_is_small_and_has_no_transparency():
    import io

    from PIL import Image

    with Image.open(io.BytesIO(make_preview(png((3000, 1500))))) as preview:
        assert (preview.format, preview.mode, preview.size) == ("JPEG", "RGB", (1200, 600))


@pytest.mark.parametrize(
    "values",
    [
        {},
        {"supabase_url": URL},
        {
            "demo_mode": True,
            "supabase_url": URL,
            "supabase_publishable_key": "p",
            "supabase_secret_key": "s",
        },
        {"demo_mode": True, "app_env": "production"},
        {
            "app_env": "production",
            "supabase_url": URL,
            "supabase_publishable_key": "p",
            "supabase_secret_key": "s",
        },
    ],
)
def test_unsafe_settings_are_refused(values):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, **values)


def test_text_models_stand_in_for_each_other_and_images_have_no_fallback():
    settings = supabase_settings()
    for agent in ("orchestrator", "rana", "nara", "kavi"):
        assert settings.fallback_for(agent) not in (None, settings.model_for(agent))
    assert settings.fallback_for("lumi") is None
    assert SECRET not in repr(settings)


def test_both_languages_are_complete():
    for key, texts in TEXTS.items():
        assert texts.keys() == {"id", "en"}, key
        fields = [set(re.findall(r"{(\w+)}", text)) for text in texts.values()]
        assert fields[0] == fields[1], key


@pytest.mark.parametrize("retries", [0, 1, 2])
def test_a_session_fits_one_minute_of_quota_and_the_90_second_target(retries):
    steps = session_steps(retries)
    for model in set(DEFAULT_MODELS.values()):
        assert sum(BUDGETS[s].total for s in steps if DEFAULT_MODELS[s] == model) <= (
            TOKENS_PER_MINUTE
        )
    duration, waited, _ = simulate(steps)
    assert waited == 0
    assert duration <= 90
