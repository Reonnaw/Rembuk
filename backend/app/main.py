import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app.agents.base import SessionContext, Team
from app.agents.kavi import Kavi
from app.agents.lumi import Lumi
from app.agents.mock import MODEL as MOCK
from app.agents.mock import mock_team
from app.agents.nara import Nara
from app.agents.orchestrator import Orchestrator
from app.agents.rana import Rana
from app.auth import AuthedUser, DemoAuthenticator, SupabaseAuthenticator
from app.config import Settings, get_settings
from app.errors import ApiError
from app.i18n import DEFAULT_LANGUAGE, Language, as_language
from app.llm.gateway import LLMGateway
from app.llm.groq import GroqProvider
from app.memory import MemoryRepository
from app.models.agents import RESULT_TYPES
from app.models.proposals import ActionProposal, Approval, Listing, ProposalEdit, PublishRequest
from app.models.report import ReportDraft
from app.models.request import DiscussionRequest
from app.publishing import Publishing
from app.report import MockReport, StructuredReport
from app.repository import Repository, SupabaseRepository
from app.runner import Runner
from app.search.tavily import TavilyProvider
from app.user_data import DemoUserData, SupabaseUserData

SERVICE = "rembuk-backend"
MAX_BODY = 2 * 1024 * 1024
MAX_DEMO_BODY = 15 * 1024 * 1024  # demo mode sends the image inside the request

log = logging.getLogger("rembuk")

# httpx logs full URLs, and a signed image URL contains a token.
logging.getLogger("httpx").setLevel(logging.WARNING)


def build_team(settings: Settings, http: httpx.AsyncClient, repository: Repository) -> Team:
    """Real agents, except for the ones named in MOCK_AGENTS."""
    llm = LLMGateway(settings, GroqProvider(settings, http))
    search = TavilyProvider(settings, http)
    real = Team(
        Orchestrator(settings.orchestrator_model, llm),
        {
            "lumi": Lumi(settings.lumi_model, llm),
            "rana": Rana(settings.rana_model, llm),
            "nara": Nara(settings.nara_model, llm, search, repository),
            "kavi": Kavi(settings.kavi_model, llm),
        },
    )
    mock = mock_team()
    return Team(
        mock.planner if "orchestrator" in settings.mocked else real.planner,
        {
            name: mock.agents[name] if name in settings.mocked else agent
            for name, agent in real.agents.items()
        },
    )


def create_app(
    settings: Settings,
    transport: httpx.AsyncBaseTransport | None = None,
    team: Team | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with httpx.AsyncClient(timeout=15, transport=transport) as http:
            state = app.state
            if settings.demo_mode:
                state.authenticate = DemoAuthenticator()
                state.repository = MemoryRepository()
                state.user_data = DemoUserData()
            else:
                state.authenticate = SupabaseAuthenticator(settings.supabase_url, http)
                state.repository = SupabaseRepository(settings, http)
                state.user_data = SupabaseUserData(
                    settings.supabase_url, settings.supabase_publishable_key, http
                )
            state.report = MockReport() if "report" in settings.mocked else StructuredReport()
            state.runner = Runner(
                team or build_team(settings, http, state.repository),
                state.repository,
                state.user_data,
            )
            state.publishing = Publishing(state.repository, state.user_data)
            yield

    app = FastAPI(title="REMBUK backend", lifespan=lifespan)

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        if request.method == "POST":
            limit = MAX_DEMO_BODY if settings.demo_mode else MAX_BODY
            length = request.headers.get("content-length", "0")
            chunked = "transfer-encoding" in request.headers
            if chunked or not length.isdigit() or int(length) > limit:
                return error_response(ApiError("request_too_large"), query_language(request))
        return await call_next(request)

    # Added last, so it wraps everything and error responses carry CORS headers too.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(ApiError)
    async def on_api_error(request: Request, error: ApiError):
        return error_response(error, query_language(request))

    @app.exception_handler(NotImplementedError)
    async def on_todo(request: Request, error: NotImplementedError):
        log.error("not implemented yet: %s", error)
        return error_response(ApiError("internal_error"), query_language(request))

    @app.exception_handler(RequestValidationError)
    async def on_invalid(request: Request, error: RequestValidationError):
        body = error.body if isinstance(error.body, dict) else {}
        language = as_language(body.get("language")) or query_language(request)
        # Field errors are left out: they would repeat the artist's input.
        return error_response(ApiError("invalid_request"), language)

    add_routes(app, settings)
    return app


def query_language(request: Request) -> Language:
    return as_language(request.query_params.get("language")) or DEFAULT_LANGUAGE


def error_response(error: ApiError, language: Language) -> JSONResponse:
    headers = {"Retry-After": str(error.retry_after_s)} if error.retry_after_s else None
    return JSONResponse(
        {"detail": error.detail(language), "code": error.code, "retryable": error.retryable},
        status_code=error.status,
        headers=headers,
    )


async def signed_in(
    request: Request,
    authorization: Annotated[str | None, Header()] = None,
    # Only for error texts. FastAPI documents it, and query_language reads it.
    language: Annotated[Language | None, Query()] = None,
) -> AuthedUser:
    return await request.app.state.authenticate(authorization)


User = Annotated[AuthedUser, Depends(signed_in)]


async def open_session(
    discussion_id: UUID, body: DiscussionRequest, request: Request, authorization: str | None
) -> SessionContext:
    try:
        user = await request.app.state.authenticate(authorization)
        if body.discussion.id != str(discussion_id):
            raise ApiError("invalid_request")
        access = await request.app.state.user_data.open_discussion(user, body)
    except ApiError as error:
        error.language = error.language or body.language
        raise
    return SessionContext(
        user=user,
        request=body,
        discussion=access.discussion,
        artwork=access.artwork,
        artist_name=access.artist_name,
        language=access.language,
    )


def add_routes(app: FastAPI, settings: Settings) -> None:
    state = app.state

    @app.get("/health")
    async def health() -> dict[str, str | bool | list[str]]:
        """Touches no other service, so it answers as soon as the process is up."""
        return {
            "status": "ready",
            "service": SERVICE,
            "mock_agents": bool(settings.mocked),
            "mocked": sorted(settings.mocked),
        }

    @app.post("/v1/discussions/{discussion_id}/runs")
    async def run(
        discussion_id: UUID,
        body: DiscussionRequest,
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> StreamingResponse:
        session = await open_session(discussion_id, body, request, authorization)
        if state.runner.is_active(session.discussion.id):
            raise ApiError("run_in_progress", session.language)
        return StreamingResponse(
            state.runner.stream(session),
            media_type="application/x-ndjson",
            headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
        )

    @app.post("/v1/discussions/{discussion_id}/reports")
    async def report(
        discussion_id: UUID,
        body: DiscussionRequest,
        request: Request,
        authorization: Annotated[str | None, Header()] = None,
    ) -> ReportDraft:
        session = await open_session(discussion_id, body, request, authorization)
        try:
            rows = await state.repository.list_results(session.user, session.discussion.id)
        except ApiError as error:
            error.language = session.language
            raise
        results = {r.agent: RESULT_TYPES[r.agent].model_validate(r.data) for r in rows}
        # Rows are oldest first, so the newest row of each agent decides.
        mocked = {
            agent for agent, model in {r.agent: r.model for r in rows}.items() if model == MOCK
        }
        return state.report.build(session, results, mocked)

    @app.get("/v1/proposals/{proposal_id}")
    async def get_proposal(proposal_id: UUID, user: User) -> ActionProposal:
        return await state.repository.get_proposal(user, str(proposal_id))

    @app.post("/v1/proposals/{proposal_id}/revisions", status_code=201)
    async def revise(proposal_id: UUID, body: ProposalEdit, user: User) -> ActionProposal:
        return await state.publishing.revise(user, str(proposal_id), body)

    @app.post("/v1/proposals/{proposal_id}/approve")
    async def approve(proposal_id: UUID, body: Approval, user: User) -> ActionProposal:
        return await state.publishing.approve(user, str(proposal_id), body.payload_hash)

    @app.post("/v1/proposals/{proposal_id}/reject")
    async def reject(proposal_id: UUID, user: User) -> ActionProposal:
        return await state.repository.reject_proposal(user, str(proposal_id))

    @app.post("/v1/listings")
    async def publish(body: PublishRequest, user: User) -> Listing:
        return await state.publishing.publish(user, body.proposal_id, body.payload_hash)

    @app.post("/v1/listings/{listing_id}/withdraw")
    async def withdraw(listing_id: UUID, user: User) -> Listing:
        return await state.publishing.withdraw(user, str(listing_id))


def app() -> FastAPI:
    """Entry point: uvicorn app.main:app --factory"""
    return create_app(get_settings())
