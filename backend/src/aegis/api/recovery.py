"""Stateless recovery previews. No resource lookup, adapter or execution endpoint."""

import asyncio
from threading import BoundedSemaphore, Event
from typing import Annotated
from uuid import UUID

from aegis.core import auth
from aegis.core import governance as gov
from aegis.core.db.connection import StoreError, transaction
from aegis.core.policy import Facts
from aegis.core.recovery.compare import Comparison, compare
from aegis.core.recovery.engine import ADAPTERS, RECOVERY, Report, Scope, assess
from aegis.core.recovery.state import Problem, Proposal
from fastapi import APIRouter, Depends, Request
from starlette.concurrency import run_in_threadpool

from .accounts import WRITE_HEADERS, SessionCookie

router = APIRouter(prefix="/recovery")


def authorize(request: Request, token: SessionCookie) -> Scope:
    engine = request.app.state.engine
    if engine is None:
        raise StoreError()
    denied = None
    with transaction(engine) as db:
        actor = auth.authenticate(db, token or "", request.app.state.settings, True)
        try:
            gov.check(db, actor, RECOVERY, correlation=UUID(request.state.request_id))
        except gov.Refusal as exc:
            denied = exc
        else:
            return Scope(
                Facts(
                    action=RECOVERY,
                    roles=tuple(actor.roles),
                    permissions=tuple(actor.permissions),
                    owned=True,
                    scoped=True,
                ),
                gov.policy(db, RECOVERY),
                {k: gov.policy(db, v) for k, v in ADAPTERS.items()},
            )
    assert denied
    raise denied


Permit = Annotated[Scope, Depends(authorize)]


async def bounded(
    request: Request, problem: Problem, scope: Scope, planning: bool = True
) -> Report:
    slots: BoundedSemaphore = request.app.state.recovery_slots
    if not slots.acquire(blocking=False):
        raise auth.Denied(429)
    cancel = Event()
    call = asyncio.create_task(
        run_in_threadpool(assess, problem, scope, cancel, planning=planning)
    )
    try:
        async with asyncio.timeout(2):
            while not call.done():
                await asyncio.wait([call], timeout=0.02)
                if not call.done() and await request.is_disconnected():
                    raise auth.Denied(499)
            return call.result()
    except TimeoutError as exc:
        raise auth.Denied(504) from exc
    finally:
        cancel.set()
        try:
            await asyncio.shield(asyncio.gather(call, return_exceptions=True))
        finally:
            slots.release()


@router.post("/compare", openapi_extra=WRITE_HEADERS)
def differences(problem: Problem, permit: Permit) -> Comparison:
    return compare(problem.state)


@router.post("/simulate", openapi_extra=WRITE_HEADERS)
async def simulate(request: Request, problem: Proposal, permit: Permit) -> Report:
    return await bounded(request, problem, permit, False)


@router.post("/verify", openapi_extra=WRITE_HEADERS)
async def verify(request: Request, problem: Proposal, permit: Permit) -> Report:
    return await bounded(request, problem, permit)


@router.post("/plan", openapi_extra=WRITE_HEADERS)
async def plan(request: Request, problem: Problem, permit: Permit) -> Report:
    return await bounded(request, problem, permit)


@router.post("/evaluate", openapi_extra=WRITE_HEADERS)
async def evaluate(request: Request, problem: Proposal, permit: Permit) -> Report:
    return await bounded(request, problem, permit)
