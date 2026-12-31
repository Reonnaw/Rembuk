"""Runs one round of a discussion and streams it as NDJSON."""

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence

from app.agents.base import AgentContext, SessionContext, Team
from app.agents.mock import MODEL as MOCK
from app.errors import ApiError
from app.i18n import t
from app.images import LoadedImage, check_image
from app.models.agents import RESULT_TYPES, KaviResult, LumiResult, NaraResult, PlanResult
from app.models.common import Strict
from app.models.events import (
    ActionProposedEvent,
    AgentStartedEvent,
    DoneEvent,
    ErrorEvent,
    Event,
    MessageEvent,
    PlanEvent,
    to_line,
)
from app.models.proposals import ActionProposal, ListingPayload, NewProposal
from app.notes import market_notes, price_sentence
from app.planning import READS, finish_plan
from app.repository import AgentResultRow, Repository
from app.user_data import UserData

log = logging.getLogger("rembuk.runner")
Emit = Callable[[Event], Awaitable[None]]


class Runner:
    def __init__(
        self,
        team: Team,
        repository: Repository,
        user_data: UserData,
        *,
        heartbeat_s: float = 10,
        timeout_s: float = 240,
    ):
        self._team = team
        self._repository = repository
        self._user_data = user_data
        self._heartbeat_s = heartbeat_s
        self._timeout_s = timeout_s
        # One process only. With several workers this has to move to the database.
        self._active: set[str] = set()

    def is_active(self, discussion_id: str) -> bool:
        return discussion_id in self._active

    async def stream(self, session: SessionContext) -> AsyncIterator[str]:
        """Yields event lines, and blank lines while waiting so proxies keep the stream open."""
        discussion_id = session.discussion.id
        if discussion_id in self._active:
            yield to_line(self._error(ApiError("run_in_progress"), session))
            return
        self._active.add(discussion_id)
        queue: asyncio.Queue[Event | None] = asyncio.Queue()
        task = asyncio.create_task(self._work(session, queue))
        # Released when the work has really stopped, also if this generator is cancelled.
        task.add_done_callback(lambda _: self._active.discard(discussion_id))
        try:
            while True:
                try:
                    event = await asyncio.wait_for(queue.get(), self._heartbeat_s)
                except TimeoutError:
                    yield "\n"
                    continue
                if event is None:
                    return
                yield to_line(event)
        finally:
            # Also reached when the browser disconnects: no further LLM call is made.
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def _work(self, session: SessionContext, queue: asyncio.Queue) -> None:
        try:
            async with asyncio.timeout(self._timeout_s):
                await self._run(session, queue.put)
        except ApiError as error:
            log.warning("run failed discussion=%s code=%s", session.discussion.id, error.code)
            await queue.put(self._error(error, session))
        except TimeoutError:
            log.warning("run failed discussion=%s code=run_timeout", session.discussion.id)
            await queue.put(self._error(ApiError("run_timeout"), session))
        except NotImplementedError as error:
            # Our own TODO text, so it is safe to log.
            log.error("not implemented yet: %s", error)
            await queue.put(self._error(ApiError("internal_error"), session))
        except Exception as error:
            # The type only: a message could contain a URL, a prompt or a key.
            log.error(
                "run failed discussion=%s type=%s", session.discussion.id, type(error).__name__
            )
            await queue.put(self._error(ApiError("internal_error"), session))
        await queue.put(None)

    @staticmethod
    def _error(error: ApiError, session: SessionContext) -> ErrorEvent:
        return ErrorEvent(
            detail=error.detail(session.language),
            code=error.code,
            retryable=error.retryable,
            retry_after_s=error.retry_after_s,
        )

    async def _run(self, session: SessionContext, emit: Emit) -> None:
        key = session.request.request_key
        rows = await self._repository.list_results(session.user, session.discussion.id)
        current = {row.agent: row for row in rows if row.request_key == key}
        results: dict[str, Strict] = {
            row.agent: RESULT_TYPES[row.agent].model_validate(row.data) for row in rows
        }

        # Newest result of each agent, and whether it came from a mock.
        mocked = {row.agent: row.model == MOCK for row in rows}

        plan = await self._plan(session, current, results)
        if "orchestrator" not in current:
            mocked["orchestrator"] = self._team.planner.model == MOCK
        await emit(
            PlanEvent(agents=[s.agent for s in plan.steps], reason=plan.reason, steps=plan.steps)
        )

        for step in plan.steps:
            agent = step.agent
            if agent not in session.request.answered_by:
                await emit(AgentStartedEvent(agent=agent))
                row = current.get(agent)
                if row is None:
                    context = AgentContext(
                        session=session,
                        step=step,
                        product_type=plan.product_type,
                        results=results,
                        load_image=lambda: self._load_image(session),
                        emit=emit,
                    )
                    result = await self._team.agents[agent].run(context)
                    model = self._team.agents[agent].model
                    mocked[agent] = model == MOCK
                    sources = [a for a in READS[agent] if mocked.get(a) and not mocked[agent]]
                    row = self._row(session, agent, result, model, sources)
                    # Saved before it is sent, so a lost connection never costs a second LLM call.
                    await self._repository.save_result(session.user, row)
                    results[agent] = result
                await emit(
                    MessageEvent.model_validate(
                        {
                            "author": agent,
                            "body": row.message_body,
                            "market_notes": row.market_notes,
                        }
                    )
                )
            if agent == "kavi":
                await self._propose(session, plan, results, any(mocked.values()), emit)

        if "orchestrator" not in session.request.answered_by:
            text = "ask_product_type" if plan.ask_product_type else "closing"
            await emit(MessageEvent(author="orchestrator", body=t(text, session.language)))
        await emit(DoneEvent())

    async def _plan(
        self,
        session: SessionContext,
        current: dict[str, AgentResultRow],
        results: dict[str, Strict],
    ) -> PlanResult:
        previous = results.get("orchestrator")
        assert previous is None or isinstance(previous, PlanResult)
        if "orchestrator" in current and previous:
            return previous
        output = await self._team.planner.plan(session, results)
        plan = finish_plan(output, session, results, previous)
        row = self._row(session, "orchestrator", plan, self._team.planner.model)
        await self._repository.save_result(session.user, row)
        return plan

    async def _load_image(self, session: SessionContext) -> LoadedImage:
        return check_image(await self._user_data.load_image(session.request, session.artwork))

    @staticmethod
    def _row(
        session: SessionContext,
        agent: str,
        result: Strict,
        model: str,
        mock_sources: Sequence[str] = (),
    ) -> AgentResultRow:
        body: str | None = getattr(result, "message", None)
        notes = []
        added = []
        if isinstance(result, NaraResult):
            added.append(price_sentence(result, session.language))
            notes = [n.model_dump() for n in market_notes(result, session.language)]
        if mock_sources:
            # A real agent that read mock results: its own text carries no label.
            names = ", ".join(name.capitalize() for name in mock_sources)
            added.append(t("based_on_mock", session.language, names=names))
        if body and added:
            end = "\n\n" + "\n\n".join(added)
            body = body[: 8000 - len(end)] + end
        return AgentResultRow(
            discussion_id=session.discussion.id,
            request_key=session.request.request_key,
            agent=agent,
            data=result.model_dump(mode="json"),
            message_body=body,
            market_notes=notes,
            model=model,
        )

    async def _propose(
        self,
        session: SessionContext,
        plan: PlanResult,
        results: dict[str, Strict],
        is_mock: bool,
        emit: Emit,
    ) -> None:
        """Proposes a listing. Agents stop here: approving and publishing are separate endpoints."""
        kavi, lumi, nara = results.get("kavi"), results.get("lumi"), results.get("nara")
        if not isinstance(kavi, KaviResult) or not isinstance(lumi, LumiResult):
            return
        if kavi.listing_draft is None or plan.product_type is None:
            return
        key = session.request.request_key
        proposal = await self._repository.find_proposal(session.user, session.discussion.id, key)
        if proposal is None:
            draft = kavi.listing_draft
            found = nara.price_range if isinstance(nara, NaraResult) else None
            proposal = await self._repository.open_proposal(
                session.user,
                NewProposal(
                    discussion_id=session.discussion.id,
                    artwork_id=session.artwork.id,
                    request_key=key,
                    origin="agent",
                    payload=ListingPayload(
                        artwork_id=session.artwork.id,
                        image_sha256=lumi.image_sha256,
                        language=session.language,
                        artist_name=session.artist_name,
                        title=draft.title[:200],
                        description=draft.description[:4000],
                        tags=[tag[:40] for tag in draft.tags if tag.strip()][:20],
                        product_type=plan.product_type,
                        license=draft.license[:1000],
                        # Only the artist sets these two, in a revision.
                        price=None,
                        contact=None,
                        is_mock=is_mock,
                    ),
                    price_range=found
                    if found and found.product_type == plan.product_type
                    else None,
                ),
            )
        await emit(ActionProposedEvent(proposal=ActionProposal(**proposal.model_dump())))
