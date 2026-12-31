"""In-memory repository for demo mode and tests. Follows the same rules as the database."""

import uuid
from datetime import UTC, datetime, timedelta

from app.errors import ApiError
from app.models.proposals import Listing, ProposalRow, payload_hash
from app.repository import AgentResultRow, CachedSearch

OPEN = ("proposed", "approved")


class MemoryRepository:
    def __init__(self):
        self._results: dict[tuple, tuple[str, AgentResultRow]] = {}
        self._proposals: dict[str, dict] = {}
        self._listings: dict[str, dict] = {}
        self._cache: dict[str, CachedSearch] = {}
        self.previews: dict[str, bytes] = {}

    async def list_results(self, user, discussion_id):
        return [
            row
            for owner, row in self._results.values()
            if owner == user.id and row.discussion_id == discussion_id
        ]

    async def save_result(self, user, row):
        key = (row.discussion_id, row.request_key, row.agent)
        self._results.setdefault(key, (user.id, row.model_copy(deep=True)))

    def _own(self, rows, user, row_id):
        row = rows.get(row_id)
        if row is None or row["user_id"] != user.id:
            raise ApiError("not_found")
        return row

    async def open_proposal(self, user, new, base_id=None):
        if base_id is not None:
            if self._own(self._proposals, user, base_id)["row"].status == "superseded":
                raise ApiError("proposal_changed")
        for item in self._proposals.values():
            row = item["row"]
            if (
                item["user_id"] == user.id
                and row.discussion_id == new.discussion_id
                and row.status in OPEN
            ):
                row.status = "superseded"
        row = ProposalRow(
            id=str(uuid.uuid4()),
            status="proposed",
            payload=new.payload,
            payload_hash=payload_hash(new.payload),
            price_range=new.price_range,
            expires_at=datetime.now(UTC) + timedelta(days=7),
            discussion_id=new.discussion_id,
            artwork_id=new.artwork_id,
            request_key=new.request_key,
        )
        self._proposals[row.id] = {"user_id": user.id, "row": row, "approved_at": None}
        return row.model_copy(deep=True)

    async def get_proposal(self, user, proposal_id):
        return self._own(self._proposals, user, proposal_id)["row"].model_copy(deep=True)

    async def find_proposal(self, user, discussion_id, request_key):
        found = [
            item["row"]
            for item in self._proposals.values()
            if item["user_id"] == user.id
            and item["row"].discussion_id == discussion_id
            and item["row"].request_key == request_key
        ]
        return found[-1].model_copy(deep=True) if found else None

    async def approve_proposal(self, user, proposal_id, expected_hash):
        item = self._own(self._proposals, user, proposal_id)
        row = item["row"]
        now = datetime.now(UTC)
        if row.status not in OPEN or row.payload_hash != expected_hash or row.expires_at <= now:
            raise ApiError("proposal_changed")
        row.status, item["approved_at"] = "approved", now
        return row.model_copy(deep=True)

    async def reject_proposal(self, user, proposal_id):
        row = self._own(self._proposals, user, proposal_id)["row"]
        if row.status not in OPEN:
            raise ApiError("proposal_changed")
        row.status = "rejected"
        return row.model_copy(deep=True)

    async def publish(self, user, proposal_id, expected_hash, image_path):
        item = self._own(self._proposals, user, proposal_id)
        row = item["row"]
        now = datetime.now(UTC)
        if row.payload_hash != expected_hash:
            raise ApiError("proposal_changed")
        if row.status == "published":
            found = next(x for x in self._listings.values() if x["proposal_id"] == row.id)
            return found["row"].model_copy(deep=True)
        if row.status != "approved" or item["approved_at"] < now - timedelta(hours=24):
            raise ApiError("not_approved")
        if row.payload.price is None:
            raise ApiError("price_missing")
        if row.payload.contact is None:
            raise ApiError("contact_missing")
        if any(
            x["artwork_id"] == row.artwork_id and x["row"].status == "published"
            for x in self._listings.values()
        ):
            raise ApiError("listing_exists")
        listing = Listing(
            id=str(uuid.uuid4()),
            status="published",
            payload=row.payload.model_copy(deep=True),
            payload_hash=row.payload_hash,
            image_path=image_path,
            published_at=now,
        )
        self._listings[listing.id] = {
            "user_id": user.id,
            "proposal_id": row.id,
            "artwork_id": row.artwork_id,
            "row": listing,
        }
        row.status = "published"
        return listing.model_copy(deep=True)

    async def get_listing(self, user, listing_id):
        return self._own(self._listings, user, listing_id)["row"].model_copy(deep=True)

    async def withdraw_listing(self, user, listing_id):
        row = self._own(self._listings, user, listing_id)["row"]
        if row.status == "published":
            row.status, row.withdrawn_at = "withdrawn", datetime.now(UTC)
        return row.model_copy(deep=True)

    async def clear_listing_image(self, user, listing_id):
        row = self._own(self._listings, user, listing_id)["row"]
        row.image_path = None
        return row.model_copy(deep=True)

    async def add_preview(self, user, jpeg):
        path = f"{uuid.uuid4()}.jpg"
        self.previews[path] = jpeg
        return path

    async def delete_preview(self, user, path):
        self.previews.pop(path, None)

    async def get_cached_search(self, user, key):
        return self._cache.get(key)

    async def cache_search(self, user, key, results):
        self._cache.setdefault(key, CachedSearch(results=results, retrieved_at=datetime.now(UTC)))
