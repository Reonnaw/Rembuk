import asyncio
import json
from pathlib import Path

import httpx
import pytest
from test_app import SECRET, URL, USER, supabase_settings

from app.auth import AuthedUser
from app.errors import ApiError
from app.repository import TABLES, SupabaseRepository

BACKEND = Path(__file__).parent.parent
ME = AuthedUser(USER, "token")


def call(action, handler, **settings):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as http:
            return await action(SupabaseRepository(supabase_settings(**settings), http))

    return asyncio.run(go())


def test_only_the_repository_reads_the_secret_key():
    users = {
        str(path.relative_to(BACKEND))
        for path in (BACKEND / "app").rglob("*.py")
        if "supabase_secret_key" in path.read_text()
    }
    assert users == {"app/config.py", "app/repository.py"}


def test_agents_cannot_reach_approval_or_publishing():
    for path in [*(BACKEND / "app/agents").glob("*.py"), BACKEND / "app/runner.py"]:
        text = path.read_text()
        assert "publishing" not in text.replace("approving and publishing are separate", "")
        assert "approve_proposal" not in text
        assert ".publish(" not in text


def test_only_four_tables_are_reachable():
    assert TABLES == {"agent_results", "action_proposals", "listings", "search_cache"}

    def refuse(request):
        raise AssertionError("a request was sent")

    for table in ("artworks", "discussions", "users", "agent_messages", "reports"):
        with pytest.raises(PermissionError):
            call(lambda repo, table=table: repo._rest("GET", table, ME), refuse)
    with pytest.raises(PermissionError):
        call(lambda repo: repo._rest("GET", "listings", None), refuse)
    with pytest.raises(PermissionError):
        call(lambda repo: repo._rest("GET", "listings", AuthedUser("")), refuse)
    with pytest.raises(PermissionError):
        call(lambda repo: repo._call("create_profile", ME), refuse)


@pytest.mark.parametrize(
    "action",
    [
        lambda r: r.list_results(ME, "d"),
        lambda r: r.get_proposal(ME, "p"),
        lambda r: r.find_proposal(ME, "d", "k"),
        lambda r: r.approve_proposal(ME, "p", "h"),
        lambda r: r.reject_proposal(ME, "p"),
        lambda r: r.get_listing(ME, "l"),
        lambda r: r.withdraw_listing(ME, "l"),
        lambda r: r.clear_listing_image(ME, "l"),
        lambda r: r.publish(ME, "p", "h", None),
    ],
)
def test_every_request_is_limited_to_the_verified_user(action):
    seen = []

    def handler(request):
        seen.append(request)
        if "/rpc/" in request.url.path:
            return httpx.Response(400, json={"code": "P0001", "message": "not_found"})
        return httpx.Response(200, json=[])

    try:
        call(action, handler)
    except ApiError:
        pass
    assert seen
    for request in seen:
        assert request.url.host == URL.removeprefix("https://")
        if "/rpc/" in request.url.path:
            assert json.loads(request.content)["p_user_id"] == USER
        else:
            assert request.url.params["user_id"] == f"eq.{USER}"


def test_database_errors_become_known_codes_without_details():
    def handler(request):
        return httpx.Response(400, json={"message": f"syntax error near {SECRET}"})

    with pytest.raises(ApiError, match="^storage_unavailable$"):
        call(lambda r: r.get_proposal(ME, "p"), handler)

    def conflict(request):
        return httpx.Response(400, json={"message": "listing_exists"})

    with pytest.raises(ApiError, match="^listing_exists$"):
        call(lambda r: r.publish(ME, "p", "h", None), conflict)


@pytest.mark.parametrize(("key", "bearer"), [(SECRET, None), ("eyJlegacy", "Bearer eyJlegacy")])
def test_new_and_legacy_keys_are_sent_the_right_way(key, bearer):
    def handler(request):
        assert request.headers["apikey"] == key
        assert request.headers.get("authorization") == bearer
        return httpx.Response(200, json=[])

    call(lambda r: r.list_results(ME, "d"), handler, supabase_secret_key=key)
