"""Local application composition, lifecycle and HTTP boundary."""

import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from threading import BoundedSemaphore
from typing import Annotated, Literal
from uuid import uuid4

from aegis.api.accounts import COOKIE, router
from aegis.api.experiments import router as experiments_router
from aegis.api.governance import router as governance_router
from aegis.api.inference import router as ai_router
from aegis.api.preview import router as preview_router
from aegis.api.recovery import router as recovery_router
from aegis.config import Settings
from aegis.core.auth import Attempts, Denied
from aegis.core.db.connection import Conflict, Readiness, StoreError, connect, probe
from aegis.core.inference import Failure, Runtime
from aegis.core.ollama import Ollama
from aegis.core.skills import bounded, reject, unique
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
    phase: int = 3
    milestone: str = "03B.3C.2B"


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
        available=[
            "Governance and consent",
            "Local model management",
            "Synthetic recovery and verification",
            "Private skill library",
        ],
    ),
    Module(id="ghost", status="planned"),
    Module(
        id="rewind",
        status="partial",
        available=[
            "Browser camera preview",
            "Local scene diagnostics",
            "Synthetic test patterns",
            "Local ArUco tracking and session references",
        ],
    ),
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
    app.state.ai = Runtime(app.state.settings, Ollama(app.state.settings))
    app.state.ready = True
    try:
        yield
    finally:
        app.state.ready = False
        await app.state.ai.provider.close()
        if app.state.engine is not None:
            app.state.engine.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Keep the public shell available independently of persistence."""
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
    app.state.settings = config
    app.state.attempts = Attempts()
    app.state.recovery_slots = BoundedSemaphore(2)
    app.state.database = config.db
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[config.ui_origin],
        allow_methods=["GET", "POST", "DELETE", "PATCH"],
        allow_headers=["X-Aegis-CSRF", "Content-Type"],
        allow_credentials=True,
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1"])

    @app.middleware("http")
    async def trace(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request.state.request_id = str(uuid4())
        try:
            if request.method in {"POST", "PATCH", "DELETE", "PUT"}:
                if (
                    request.headers.get("origin") != config.ui_origin
                    or request.headers.get("x-aegis-csrf") != "1"
                ):
                    raise Denied(403)
                if (
                    request.method != "DELETE"
                    and request.headers.get("content-type", "").split(";")[0]
                    != "application/json"
                ):
                    raise Denied(415)
                limit = (
                    262144 if request.url.path.startswith(PREFIX + "/skills") else 8192
                )
                length = request.headers.get(
                    "content-length", "0" if request.method == "DELETE" else ""
                )
                if (
                    not length.isdigit()
                    or int(length) > limit
                    or request.headers.get("transfer-encoding")
                ):
                    raise Denied(413)
                if (
                    request.url.path.startswith(PREFIX + "/recovery/")
                    or request.url.path.startswith(PREFIX + "/rewind/")
                    or request.url.path == PREFIX + "/ai/recovery"
                ):
                    raw = await request.body()
                    if len(raw) > limit:
                        raise Denied(413)
                    try:
                        bounded(
                            json.loads(
                                raw, object_pairs_hook=unique, parse_constant=reject
                            )
                        )
                    except (ValueError, RecursionError) as exc:
                        raise Denied(422) from exc
                if request.url.path.startswith(PREFIX + "/skills"):
                    request.state.raw = await request.body()
            response = await call_next(request)
            if response.status_code == 400:
                response = failure(
                    request, 400, "bad_request", "Host or origin rejected."
                )
        except Denied as error:
            response = failure(request, error.status, "rejected", "Request rejected.")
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

    @app.exception_handler(Denied)
    async def denied(request: Request, exc: Denied) -> Response:
        result = failure(
            request,
            exc.status,
            "rejected",
            {
                401: "Authentication required or credentials invalid.",
                403: "Access denied.",
                404: "Resource not found.",
                409: "Request could not be completed.",
                422: "Invalid input.",
                429: "Too many attempts. Try later.",
            }.get(exc.status, "Request rejected."),
        )
        if exc.kind == "invalid_session":
            result.delete_cookie(
                COOKIE,
                path="/api/v1",
                httponly=True,
                secure=config.secure_cookie,
                samesite="strict",
            )
        if exc.status == 429:
            result.headers["Retry-After"] = "60"
        return result

    @app.exception_handler(StoreError)
    async def storage(request: Request, exc: StoreError) -> Response:
        if isinstance(exc, Conflict):
            return failure(request, 409, "conflict", "Request could not be completed.")
        return failure(request, 503, "unavailable", "Service unavailable.")

    @app.exception_handler(Failure)
    async def inference_failure(request: Request, exc: Failure) -> Response:
        return failure(
            request,
            exc.status,
            exc.code,
            "Local inference request could not be completed.",
        )

    app.include_router(preview_router, prefix=PREFIX)
    app.include_router(
        recovery_router,
        prefix=PREFIX,
        responses={
            code: {"model": Error} for code in (401, 403, 413, 415, 422, 429, 503, 504)
        },
    )
    app.include_router(
        experiments_router,
        prefix=PREFIX,
    )
    app.include_router(
        ai_router,
        prefix=PREFIX,
        responses={
            code: {"model": Error} for code in (401, 403, 413, 415, 429, 502, 503, 504)
        },
    )
    app.include_router(
        governance_router,
        prefix=PREFIX,
        responses={
            code: {"model": Error} for code in (401, 403, 404, 409, 413, 415, 429, 503)
        },
    )
    app.include_router(
        router,
        responses={
            code: {"model": Error} for code in (401, 403, 404, 409, 413, 415, 429, 503)
        },
    )

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError) -> Response:
        return failure(request, 422, "invalid_request", "Check request fields.")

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
