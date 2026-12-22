"""Read-only local application metadata and lifecycle probes."""

import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from uuid import uuid4

from aegis.config import Settings
from aegis.core.db.connection import Readiness, connect, probe
from fastapi import FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from starlette.exceptions import HTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

log = logging.getLogger("aegis")
log.addHandler(logging.StreamHandler())
log.propagate = False
PREFIX = "/api/v1"


class Health(BaseModel):
    status: Literal["ok"] = "ok"


class Info(BaseModel):
    name: str = "Aegis Mesh"
    version: str = "0.1.0"
    phase: int = 1


class Module(BaseModel):
    id: Literal["core", "ghost", "rewind", "echo"]
    status: Literal["partial", "planned", "unavailable"]
    available: list[str] = []


class Error(BaseModel):
    code: str
    message: str
    request_id: str


class NoQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Filters(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["partial", "planned", "unavailable"] | None = None


modules = [
    Module(
        id="core",
        status="partial",
        available=["Application shell", "Health checks", "Module directory"],
    ),
    Module(id="ghost", status="planned"),
    Module(id="rewind", status="planned"),
    Module(id="echo", status="planned"),
]


def failure(request: Request, status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        Error(
            code=code, message=message, request_id=request.state.request_id
        ).model_dump(),
        status_code=status,
    )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    db = app.state.database
    app.state.engine = connect(db) if db else None
    app.state.ready = True
    try:
        yield
    finally:
        app.state.ready = False
        if app.state.engine is not None:
            app.state.engine.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Construct an isolated application without database or model dependencies."""
    config = settings or Settings()
    log.setLevel(config.log_level)
    app = FastAPI(
        title=Info().name,
        version=Info().version,
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url="/api/openapi.json",
        responses={422: {"model": Error}, 500: {"model": Error}},
    )
    app.state.database = config.db
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[config.ui_origin],
        allow_methods=["GET"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

    @app.middleware("http")
    async def trace(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request.state.request_id = str(uuid4())
        try:
            response = await call_next(request)
            if response.status_code == 400:
                response = failure(
                    request, 400, "bad_request", "Host or origin rejected."
                )
        except Exception:
            response = failure(
                request, 500, "internal_error", "Request could not be completed."
            )
        response.headers["X-Request-ID"] = request.state.request_id
        response.headers["Cache-Control"] = "no-store"
        log.log(
            logging.ERROR if response.status_code >= 500 else logging.INFO,
            json.dumps(
                {
                    "event": "request",
                    "request_id": request.state.request_id,
                    "status": response.status_code,
                }
            ),
        )
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> Response:
        return failure(request, 422, "invalid_request", "Check query parameters.")

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> Response:
        return failure(
            request,
            exc.status_code,
            "http_error",
            {404: "Resource not found.", 405: "Method not allowed."}.get(
                exc.status_code, "Request rejected."
            ),
        )

    @app.get(
        PREFIX + "/health", response_model=Health, responses={503: {"model": Error}}
    )
    async def health(
        request: Request, query: Annotated[NoQuery, Query()]
    ) -> Health | Response:
        """Report lifecycle readiness for this local process only."""
        if not getattr(app.state, "ready", False):
            return failure(request, 503, "unavailable", "Application is not ready.")
        return Health()

    @app.get(PREFIX + "/readiness")
    def readiness(query: Annotated[NoQuery, Query()]) -> Readiness:
        """Report persistence readiness independently of shell liveness."""
        if not getattr(app.state, "ready", False):
            return Readiness()
        return probe(app.state.engine)

    @app.get(PREFIX + "/info")
    async def info(query: Annotated[NoQuery, Query()]) -> Info:
        """Return public build metadata."""
        return Info()

    @app.get(PREFIX + "/modules")
    async def directory(filters: Annotated[Filters, Query()]) -> list[Module]:
        """List module maturity and only currently available features."""
        return [
            m for m in modules if filters.status is None or filters.status == m.status
        ]

    return app
