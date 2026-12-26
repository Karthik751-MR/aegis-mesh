"""Browser preview authorization only. No media, coordinates or device metadata."""

from uuid import UUID

from aegis.core import governance as gov
from aegis.core.db.models import GovernanceRequest
from aegis.core.policy import MARKERS, PREVIEW, Closed, Decision
from fastapi import APIRouter, Request
from pydantic import UUID4, Field

from .accounts import DB, WRITE_HEADERS, Principal, throttle

router = APIRouter(prefix="/rewind/preview")


class Start(Closed):
    analysis: bool = Field(default=False, strict=True)
    attempt: UUID4
    consent: bool = Field(strict=True)


class Session(Closed):
    analysis: bool = Field(default=False, strict=True)
    attempt: UUID4
    ticket: UUID


class Lease(Closed):
    ticket: UUID
    remaining_ms: int


def scope(data: Session, db: DB, actor: Principal) -> GovernanceRequest:
    t = gov.locked(db, actor, data.ticket)
    if (
        t.action != (MARKERS if data.analysis else PREVIEW)
        or t.actor_id != actor.user.id
        or t.session_id != actor.session.id
        or t.resource_id != data.attempt
    ):
        gov.refuse(db, actor.user.id, PREVIEW, "SCOPE", 404)
    return t


@router.post("/check", openapi_extra=WRITE_HEADERS)
def check(data: Session, db: DB, actor: Principal) -> Lease:
    t = scope(data, db, actor)
    result = gov.refresh(db, actor.user.id, t)
    end = min(t.expires_at, actor.session.idle_until, actor.session.expires_at)
    remaining = int((end - gov.now()).total_seconds() * 1000)
    if result.decision != Decision.ALLOW or t.state != "CONSENTED" or remaining <= 0:
        gov.refuse(db, actor.user.id, t.action, result.reason, 403, t.policy_version, t)
    return Lease(ticket=t.id, remaining_ms=remaining)


@router.post("/start", openapi_extra=WRITE_HEADERS)
def start(data: Start, request: Request, db: DB, actor: Principal) -> Lease:
    throttle(request, actor.user.email or "")
    action = MARKERS if data.analysis else PREVIEW
    if not data.consent:
        gov.refuse(db, actor.user.id, action, "CONSENT_REQUIRED")
    t = gov.open_request(
        db,
        actor,
        gov.PreviewScope(
            attempt=data.attempt,
            action="rewind.markers" if data.analysis else "rewind.preview",
        ),
    )
    gov.consent(db, actor, gov.Choice(request_id=t.id, decision="grant"))
    return check(
        Session(attempt=data.attempt, ticket=t.id, analysis=data.analysis), db, actor
    )


@router.post("/stop", openapi_extra=WRITE_HEADERS)
def stop(data: Session, db: DB, actor: Principal) -> None:
    t = scope(data, db, actor)
    if t.state == "CONSENTED":
        gov.revoke(db, actor, t.id)
