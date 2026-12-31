"""Approval and publishing. Agents have no reference to this module."""

import asyncio
import logging

from app.auth import AuthedUser
from app.errors import ApiError
from app.images import check_image, make_preview
from app.models.proposals import Listing, NewProposal, ProposalEdit, ProposalRow, payload_hash
from app.repository import Repository
from app.user_data import UserData

log = logging.getLogger("rembuk.publishing")


class Publishing:
    def __init__(self, repository: Repository, user_data: UserData):
        self._repository = repository
        self._user_data = user_data

    async def revise(self, user: AuthedUser, proposal_id: str, edit: ProposalEdit) -> ProposalRow:
        """Every edit is a new proposal with a new hash, so an earlier approval ends."""
        base = await self._repository.get_proposal(user, proposal_id)
        payload = edit.apply(base.payload)
        found = base.price_range
        return await self._repository.open_proposal(
            user,
            NewProposal(
                discussion_id=base.discussion_id,
                artwork_id=base.artwork_id,
                request_key=base.request_key,
                origin="artist",
                payload=payload,
                price_range=found if found and found.product_type == payload.product_type else None,
            ),
            base_id=base.id,
        )

    async def approve(self, user: AuthedUser, proposal_id: str, expected_hash: str) -> ProposalRow:
        proposal = await self._repository.get_proposal(user, proposal_id)
        if proposal.payload_hash != expected_hash:
            raise ApiError("proposal_changed")
        if proposal.payload.price is None:
            raise ApiError("price_missing")
        if proposal.payload.contact is None:
            raise ApiError("contact_missing")
        return await self._repository.approve_proposal(user, proposal_id, expected_hash)

    async def publish(self, user: AuthedUser, proposal_id: str, expected_hash: str) -> Listing:
        proposal = await self._repository.get_proposal(user, proposal_id)
        if (
            proposal.payload_hash != expected_hash
            or payload_hash(proposal.payload) != expected_hash
        ):
            raise ApiError("proposal_changed")
        if proposal.status == "published":
            return await self._repository.publish(user, proposal_id, expected_hash, None)
        if proposal.status != "approved":
            raise ApiError("not_approved")

        path = None
        original = await self._user_data.load_original(user, proposal.artwork_id)
        if original is not None:
            if check_image(original).sha256 != proposal.payload.image_sha256:
                raise ApiError("image_changed")
            preview = await asyncio.to_thread(make_preview, original)
            path = await self._repository.add_preview(user, preview)
        try:
            listing = await self._repository.publish(user, proposal_id, expected_hash, path)
        except ApiError as error:
            # After a storage error the listing may exist, so its image has to stay.
            if path and error.code != "storage_unavailable":
                await self._discard(user, path)
            raise
        if path and listing.image_path != path:
            # A parallel request published first, with its own copy.
            await self._discard(user, path)
        return listing

    async def withdraw(self, user: AuthedUser, listing_id: str) -> Listing:
        """Hides the page first, then deletes the image copy. Safe to repeat."""
        listing = await self._repository.withdraw_listing(user, listing_id)
        if listing.image_path is None:
            return listing
        try:
            await self._repository.delete_preview(user, listing.image_path)
        except ApiError:
            raise ApiError("preview_not_removed") from None
        return await self._repository.clear_listing_image(user, listing_id)

    async def _discard(self, user: AuthedUser, path: str) -> None:
        try:
            await self._repository.delete_preview(user, path)
        except ApiError:
            log.error("unused preview left in the bucket path=%s", path)
