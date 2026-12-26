"""Commit the authorization before contacting Ollama. Hold no SQL locks across I/O."""

import asyncio
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from aegis.core import auth
from aegis.core import governance as gov
from aegis.core.db.connection import StoreError, transaction
from aegis.core.inference import (
    CASES,
    Answer,
    Case,
    Diagnostics,
    Failure,
    Prompt,
    Runtime,
    Status,
)
from aegis.core.policy import visual_scope
from aegis.core.recovery.proposals import BoardRequest, Generated, decode
from aegis.core.vision import CANDIDATES, VisionModelDescriptor
from aegis.core.vision_evaluation import TASKS, Exercise, exercise
from fastapi import APIRouter, Depends, Path, Request
from starlette.concurrency import run_in_threadpool

from .accounts import WRITE_HEADERS, SessionCookie

router = APIRouter(prefix="/ai")


@dataclass(frozen=True)
class Permit:
    uid: UUID
    action: str
    version: int
    request_id: UUID
    runtime: Runtime


def guard(action: str, *, recovery: bool = False) -> Callable[..., Permit]:
    def authorize(request: Request, token: SessionCookie) -> Permit:
        engine = request.app.state.engine
        if engine is None:
            raise StoreError()
        key = UUID(request.state.request_id)
        denied = None
        with transaction(engine) as db:
            actor = auth.authenticate(
                db, token or "", request.app.state.settings, request.method == "POST"
            )
            try:
                if recovery:
                    gov.check(db, actor, "core.recovery", correlation=key)
                if action == "core.benchmark":
                    gov.check(db, actor, "core.generate", record=False)
                version = gov.check(
                    db,
                    actor,
                    action,
                    record=request.method == "POST",
                    correlation=key,
                )
            except gov.Refusal as error:
                denied = error
        if denied:
            raise denied
        return Permit(
            actor.user.id,
            action,
            version,
            key,
            request.app.state.ai,
        )

    return authorize


@router.get("/status")
async def status(permit: Annotated[Permit, Depends(guard("core.models"))]) -> Status:
    ai = permit.runtime
    return await ai.bounded(ai.provider.status, 5)


@router.get("/diagnostics")
async def diagnostics(
    permit: Annotated[Permit, Depends(guard("core.diagnostics"))],
) -> Diagnostics:
    ai = permit.runtime
    return await ai.bounded(ai.provider.diagnostics, 5)


def record(request: Request, permit: Permit, reason: str) -> None:
    with transaction(request.app.state.engine) as db:
        gov.audit(
            db,
            permit.uid,
            permit.action,
            "inference",
            "SUCCESS" if reason == "completed" else "FAILED",
            reason,
            permit.version,
            correlation=permit.request_id,
        )


async def run(
    request: Request, permit: Permit, prompt: Prompt, structured: bool = False
) -> Answer:
    call = asyncio.create_task(
        permit.runtime.generate(permit.request_id, prompt, structured)
    )
    reason = "cancelled"
    try:
        while not call.done():
            await asyncio.wait([call], timeout=0.1)
            if not call.done() and await request.is_disconnected():
                raise Failure("cancelled", 499)
        answer = await call
        reason = "completed"
        return answer
    except Failure as exc:
        reason = exc.code
        raise
    finally:
        if not call.done():
            call.cancel()
        await asyncio.gather(call, return_exceptions=True)
        await run_in_threadpool(record, request, permit, reason)


@router.post("/generate", openapi_extra=WRITE_HEADERS)
async def generate(
    request: Request,
    prompt: Prompt,
    permit: Annotated[Permit, Depends(guard("core.generate"))],
) -> Answer:
    return await run(request, permit, prompt)


@router.post("/benchmark", openapi_extra=WRITE_HEADERS)
async def benchmark(
    request: Request,
    case: Case,
    permit: Annotated[Permit, Depends(guard("core.benchmark"))],
) -> Answer:
    return await run(
        request, permit, Prompt(text=CASES[case.task]), case.task == "json"
    )


@router.post("/recovery", openapi_extra=WRITE_HEADERS)
async def propose(
    request: Request,
    board: BoardRequest,
    permit: Annotated[Permit, Depends(guard("core.generate", recovery=True))],
) -> Generated:
    return decode(await run(request, permit, board.prompt()))


@router.get("/vision/catalog")
def visual_catalog(
    permit: Annotated[Permit, Depends(guard("core.models"))],
) -> tuple[VisionModelDescriptor, ...]:
    return CANDIDATES


@router.get("/vision/diagram/{index}")
def visual_diagram(
    permit: Annotated[Permit, Depends(guard("core.benchmark"))],
    index: Annotated[int, Path(ge=0, lt=len(TASKS))],
) -> Exercise:
    if not visual_scope("evaluation", permit.action):
        raise Failure("vision_denied", 403)
    return exercise(index)
