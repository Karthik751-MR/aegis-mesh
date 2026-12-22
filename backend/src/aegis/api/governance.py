"""Authenticated governance projections. No route issues an execution token."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from aegis.core import governance as gov
from aegis.core.db.models import Consent, GovernanceEvent, PolicyRevision
from aegis.core.db.models import GovernanceRequest as Ticket
from aegis.core.policy import (
    OWN,
    RULES,
    Closed,
    Policy,
    Scenario,
    Verdict,
    simulate,
)
from fastapi import APIRouter, Body, Query, Request
from sqlalchemy import or_, select

from .accounts import DB, WRITE_HEADERS, Principal, throttle

router = APIRouter(prefix="/governance")


class Empty(Closed):
    pass


class Event(Closed):
    id: UUID
    correlation_id: UUID
    actor_id: UUID
    action: str
    module: str
    kind: str
    decision: str
    reason: str
    policy_version: int
    created_at: datetime


class Simulation(Closed):
    synthetic: Literal[True] = True
    executed: Literal[False] = False
    scenario: Scenario
    verdict: Verdict
    policy: Policy | None


def personal(db: DB, actor: Principal) -> None:
    gov.check(db, actor, "core.history", record=False)


@router.get("/policies")
def rules(db: DB, actor: Principal) -> list[Policy]:
    personal(db, actor)
    return [item for action in RULES if (item := gov.policy(db, action))]


@router.get("/policies/{action}")
def versions(
    action: str,
    db: DB,
    actor: Principal,
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
) -> list[Policy]:
    personal(db, actor)
    if action not in RULES:
        gov.refuse(db, actor.user.id, action, "UNKNOWN_ACTION", 404)
    rows = db.scalars(
        select(PolicyRevision)
        .where(PolicyRevision.action == action)
        .order_by(PolicyRevision.version.desc())
        .offset(offset)
        .limit(limit)
    )
    result = [
        Policy(
            rule=RULES[action],
            version=r.version,
            enabled=r.enabled,
            max_count=r.max_count,
        )
        for r in rows
    ]
    if len(result) < limit and (
        result
        or offset == 0
        or db.get(PolicyRevision, (action, offset + 1)) is not None
    ):
        result.append(Policy(rule=RULES[action]))
    return result


@router.post("/policies", status_code=201, openapi_extra=WRITE_HEADERS)
def create_override(
    data: gov.InitialOverride, request: Request, db: DB, actor: Principal
) -> Policy:
    throttle(request, actor.user.email or "")
    return gov.revise_policy(db, actor, data.action, data)


@router.patch("/policies/{action}", openapi_extra=WRITE_HEADERS)
def update_policy(
    action: str, data: gov.PolicyEdit, request: Request, db: DB, actor: Principal
) -> Policy:
    throttle(request, actor.user.email or "")
    return gov.revise_policy(db, actor, action, data)


@router.post("/simulate", openapi_extra=WRITE_HEADERS)
def preview(data: Scenario, db: DB, actor: Principal) -> Simulation:
    actor.require(OWN)
    policy = gov.policy(db, data.action)
    return Simulation(scenario=data, policy=policy, verdict=simulate(data, policy))


@router.post("/requests", status_code=201, openapi_extra=WRITE_HEADERS)
def submit(data: gov.Proposal, db: DB, actor: Principal) -> gov.Summary:
    return gov.summarize(db, actor, gov.open_request(db, actor, data))


@router.get("/requests")
def requests(
    db: DB,
    actor: Principal,
    view: Literal["mine", "inbox"] = "mine",
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
) -> list[gov.Summary]:
    personal(db, actor)
    if view == "inbox":
        gov.check(db, actor, "core.review", record=False)
    match = Ticket.reviewer_id if view == "inbox" else Ticket.actor_id
    query = (
        select(Ticket)
        .where(match == actor.user.id)
        .order_by(Ticket.created_at.desc(), Ticket.id)
        .offset(offset)
        .limit(limit)
        .with_for_update()
    )
    return [gov.summarize(db, actor, t) for t in db.scalars(query)]


@router.get("/requests/{key}")
def detail(key: UUID, db: DB, actor: Principal) -> gov.Summary:
    personal(db, actor)
    return gov.summarize(db, actor, gov.locked(db, actor, key))


@router.post("/requests/{key}/{operation}", openapi_extra=WRITE_HEADERS)
def respond(
    key: UUID,
    operation: Literal["approve", "reject", "cancel"],
    data: Annotated[Empty, Body()],
    db: DB,
    actor: Principal,
) -> gov.Summary:
    personal(db, actor)
    return gov.decide(db, actor, key, operation)


@router.get("/consents")
def grants(
    db: DB,
    actor: Principal,
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
) -> list[gov.Summary]:
    personal(db, actor)
    rows = db.scalars(
        select(Ticket)
        .join(Consent)
        .where(Ticket.actor_id == actor.user.id)
        .order_by(Ticket.created_at.desc(), Ticket.id)
        .offset(offset)
        .limit(limit)
        .with_for_update(of=Ticket)
    )
    return [gov.summarize(db, actor, t) for t in rows]


@router.post("/consents", openapi_extra=WRITE_HEADERS)
def choose(data: gov.Choice, db: DB, actor: Principal) -> gov.Summary:
    return gov.consent(db, actor, data)


@router.post("/consents/{key}/revoke", openapi_extra=WRITE_HEADERS)
def withdraw(key: UUID, data: Empty, db: DB, actor: Principal) -> gov.Summary:
    return gov.revoke(db, actor, key)


@router.get("/events")
def events(
    db: DB,
    actor: Principal,
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    correlation_id: UUID | None = None,
    system: bool = False,
) -> list[Event]:
    personal(db, actor)
    q = select(GovernanceEvent)
    if system:
        if (
            "administrator" not in actor.roles
            or "events.review" not in actor.permissions
        ):
            gov.refuse(db, actor.user.id, "core.history", "PERMISSION")
    else:
        q = q.where(
            or_(
                GovernanceEvent.owner_id == actor.user.id,
                GovernanceEvent.actor_id == actor.user.id,
            )
        )
    if correlation_id:
        q = q.where(GovernanceEvent.correlation_id == correlation_id)
    rows = db.scalars(
        q.order_by(GovernanceEvent.created_at.desc(), GovernanceEvent.id)
        .offset(offset)
        .limit(limit)
    )
    return [
        Event.model_validate(
            {
                k: getattr(row, k) if k != "module" else row.action.split(".")[0]
                for k in Event.model_fields
            }
        )
        for row in rows
    ]
