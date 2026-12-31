import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from conftest import DISCUSSION, messages_from, note, png, run
from pydantic import ValidationError

from app.auth import DEMO_USER_ID, AuthedUser
from app.errors import ApiError
from app.models.agents import ListingDraft
from app.models.proposals import ListingPayload, payload_hash

PRICE = {"amount": "150000", "currency": "IDR"}
CONTACT = "halo@contoh.example"


def proposed(client):
    found = run(client)
    return next(e for e in found if e["type"] == "action_proposed")["proposal"]


def post(client, path, json=None):
    return client.post(path, json=json)


def revise(client, proposal, **edit):
    return post(client, f"/v1/proposals/{proposal['id']}/revisions", edit)


def approve(client, proposal, expected=None):
    return post(
        client,
        f"/v1/proposals/{proposal['id']}/approve",
        {"payload_hash": expected or proposal["payload_hash"]},
    )


def publish(client, proposal, expected=None):
    return post(
        client,
        "/v1/listings",
        {"proposal_id": proposal["id"], "payload_hash": expected or proposal["payload_hash"]},
    )


def code(response):
    return response.status_code, response.json()["code"]


def approved(client):
    proposal = revise(client, proposed(client), price=PRICE, contact=CONTACT).json()
    assert approve(client, proposal).status_code == 200
    return proposal


def test_approved_content_is_published_unchanged_and_only_once(client):
    proposal = approved(client)
    listing = publish(client, proposal).json()
    assert listing["status"] == "published"
    assert listing["payload"] == proposal["payload"]
    assert listing["payload_hash"] == proposal["payload_hash"]
    assert publish(client, proposal).json()["id"] == listing["id"]


def test_nothing_is_published_without_approval(client):
    proposal = revise(client, proposed(client), price=PRICE, contact=CONTACT).json()
    assert code(publish(client, proposal)) == (409, "not_approved")


def test_agents_cannot_set_a_price_and_approval_needs_one(client):
    proposal = proposed(client)
    assert proposal["payload"]["price"] is None
    assert code(approve(client, proposal)) == (409, "price_missing")


def test_an_edit_after_approval_needs_a_new_approval(client):
    old = approved(client)
    new = revise(client, old, title="Judul baru").json()
    assert new["payload_hash"] != old["payload_hash"]
    assert code(publish(client, old)) == (409, "not_approved")
    assert code(publish(client, new)) == (409, "not_approved")
    assert code(revise(client, old, title="Lain")) == (409, "proposal_changed")


def test_a_new_draft_from_the_agents_ends_an_older_approval(client):
    first = run(client)
    proposal = next(e for e in first if e["type"] == "action_proposed")["proposal"]
    proposal = revise(client, proposal, price=PRICE, contact=CONTACT).json()
    approve(client, proposal)
    run(client, messages=[*messages_from(first), note("Tulis ulang", agents=["kavi"])])
    assert code(publish(client, proposal)) == (409, "not_approved")


def test_a_wrong_hash_is_refused(client):
    proposal = revise(client, proposed(client), price=PRICE, contact=CONTACT).json()
    assert code(approve(client, proposal, "0" * 64)) == (409, "proposal_changed")
    approve(client, proposal)
    assert code(publish(client, proposal, "0" * 64)) == (409, "proposal_changed")


def test_protected_fields_cannot_be_edited(client):
    proposal = proposed(client)
    for field, value in (("is_mock", False), ("image_sha256", "0" * 64), ("artwork_id", "x")):
        assert code(revise(client, proposal, **{field: value})) == (422, "invalid_request")
    assert revise(client, proposal, price={"amount": "0", "currency": "IDR"}).status_code == 422


def test_a_new_product_type_drops_the_price_range(client):
    proposal = proposed(client)
    assert proposal["price_range"]["basis"] == "asking_price"
    same_type = revise(client, proposal, title="Lain").json()
    assert same_type["price_range"] is not None
    assert revise(client, same_type, product_type="sticker").json()["price_range"] is None


def test_old_approvals_expire(client):
    proposal = approved(client)
    item = client.app.state.repository._proposals[proposal["id"]]
    item["approved_at"] = datetime.now(UTC) - timedelta(hours=25)
    assert code(publish(client, proposal)) == (409, "not_approved")


def test_withdraw_then_publish_again_with_a_new_approval(client):
    first = approved(client)
    listing = publish(client, first).json()
    again = revise(client, first, title="Versi kedua").json()
    approve(client, again)
    assert code(publish(client, again)) == (409, "listing_exists")

    withdrawn = post(client, f"/v1/listings/{listing['id']}/withdraw").json()
    assert withdrawn["status"] == "withdrawn"
    assert publish(client, first).json()["status"] == "withdrawn"
    assert publish(client, again).json()["status"] == "published"


def test_rejected_proposals_cannot_be_approved(client):
    proposal = revise(client, proposed(client), price=PRICE, contact=CONTACT).json()
    assert post(client, f"/v1/proposals/{proposal['id']}/reject").json()["status"] == "rejected"
    assert code(approve(client, proposal)) == (409, "proposal_changed")


def test_errors_follow_the_language_parameter(client):
    missing = client.get(f"/v1/proposals/{DISCUSSION}?language=en")
    assert missing.status_code == 404
    assert missing.json()["detail"].startswith("This item does not exist")


class Originals:
    """Stands in for the private bucket."""

    def __init__(self, data):
        self.data = data

    async def load_original(self, user, artwork_id):
        return self.data


@pytest.fixture
def state(client):
    return client.app.state


def test_the_public_copy_appears_on_publish_and_goes_on_withdrawal(client, state):
    state.publishing._user_data = Originals(png())  # the file Lumi read
    listing = publish(client, approved(client)).json()
    assert list(state.repository.previews) == [listing["image_path"]]
    withdrawn = post(client, f"/v1/listings/{listing['id']}/withdraw").json()
    assert withdrawn["image_path"] is None
    assert state.repository.previews == {}


def test_a_different_file_is_not_published(client, state):
    state.publishing._user_data = Originals(png(color=(255, 0, 0, 255)))
    assert code(publish(client, approved(client))) == (409, "image_changed")
    assert state.repository.previews == {}


def test_withdrawal_hides_the_page_even_if_the_copy_cannot_be_deleted(client, state, monkeypatch):
    state.publishing._user_data = Originals(png())
    listing = publish(client, approved(client)).json()
    delete = state.repository.delete_preview

    async def fail(user, path):
        raise ApiError("storage_unavailable")

    monkeypatch.setattr(state.repository, "delete_preview", fail)
    path = f"/v1/listings/{listing['id']}/withdraw"
    assert code(post(client, path)) == (502, "preview_not_removed")
    monkeypatch.setattr(state.repository, "delete_preview", delete)
    assert post(client, path).json()["image_path"] is None


def test_every_repository_read_and_write_checks_the_owner(client, state):
    proposal = approved(client)
    listing = publish(client, proposal).json()
    stranger, repository = AuthedUser("someone-else"), state.repository

    async def attempts():
        assert await repository.list_results(stranger, DISCUSSION) == []
        assert len(await repository.list_results(AuthedUser(DEMO_USER_ID), DISCUSSION)) == 5
        for call in (
            repository.get_proposal(stranger, proposal["id"]),
            repository.approve_proposal(stranger, proposal["id"], proposal["payload_hash"]),
            repository.reject_proposal(stranger, proposal["id"]),
            repository.publish(stranger, proposal["id"], proposal["payload_hash"], None),
            repository.get_listing(stranger, listing["id"]),
            repository.withdraw_listing(stranger, listing["id"]),
        ):
            with pytest.raises(ApiError, match="not_found"):
                await call

    asyncio.run(attempts())


def test_equal_text_has_an_equal_hash(client):
    payload = proposed(client)["payload"]
    composed = ListingPayload.model_validate({**payload, "title": "Caf\u00e9"})
    decomposed = ListingPayload.model_validate({**payload, "title": "Cafe\u0301 "})
    assert payload_hash(composed) == payload_hash(decomposed)


def test_a_public_contact_is_required_and_only_the_artist_adds_it(client):
    proposal = proposed(client)
    assert proposal["payload"]["contact"] is None
    assert "terlihat publik" in proposal["contact_notice"]
    priced = revise(client, proposal, price=PRICE).json()
    assert code(approve(client, priced)) == (409, "contact_missing")


def test_the_contact_is_locked_by_the_approval(client):
    old = approved(client)
    assert old["payload"]["contact"] == CONTACT
    new = revise(client, old, contact="https://portofolio.example/ayu").json()
    assert new["payload_hash"] != old["payload_hash"]
    assert code(publish(client, old)) == (409, "not_approved")
    approve(client, new)
    listing = publish(client, new).json()
    assert listing["payload"]["contact"] == "https://portofolio.example/ayu"


def test_agent_output_has_no_place_for_a_contact():
    with pytest.raises(ValidationError):
        ListingDraft.model_validate(
            {"title": "t", "description": "d", "tags": [], "license": "l", "contact": CONTACT}
        )


@pytest.mark.parametrize(
    "contact",
    [
        "http://portofolio.example",
        "javascript:alert(1)",
        "mailto:halo@contoh.example",
        "https://portofolio.example halo@contoh.example",
        "halo@contoh.example, lain@contoh.example",
        "https://user:pass@portofolio.example",
        'https://portofolio.example/"onclick="x',
        "https://localhost",
        "https://[",
        "+62 812 0000 0000",
        "",
    ],
)
def test_other_contacts_are_refused(client, contact):
    assert code(revise(client, proposed(client), contact=contact)) == (422, "invalid_request")
