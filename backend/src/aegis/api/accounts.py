"""Browser account transport. Only public projections leave Core."""

import json
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Annotated, Any, Literal
from uuid import UUID, uuid4

from aegis.core import auth
from aegis.core import governance as gov
from aegis.core.db import skills
from aegis.core.db.connection import StoreError, transaction
from aegis.core.db.models import AuthEvent, LoginSession, Revision, Skill
from aegis.core.skills import validate
from fastapi import APIRouter, Depends, Request, Response
from fastapi.security import APIKeyCookie
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/v1")
COOKIE = "aegis_session"
# The transport middleware checks these before FastAPI parses the body.
WRITE_HEADERS = {
    "parameters": [
        {
            "in": "header",
            "name": "Origin",
            "required": True,
            "schema": {"type": "string"},
            "description": "Configured exact UI origin",
        },
        {
            "in": "header",
            "name": "X-Aegis-CSRF",
            "required": True,
            "schema": {"type": "string", "const": "1"},
        },
    ]
}
SessionCookie = Annotated[
    str | None, Depends(APIKeyCookie(name=COOKIE, auto_error=False))
]


class Account(BaseModel):
    id: UUID
    email: str
    email_verified: Literal[False] = False
    display_name: str
    roles: list[str]
    permissions: list[str]


class Device(BaseModel):
    id: UUID
    current: bool
    created_at: datetime
    last_activity: datetime
    idle_until: datetime
    expires_at: datetime


class Event(BaseModel):
    kind: str
    created_at: datetime


class Saved(BaseModel):
    skill_id: UUID
    revision: int
    name: str
    created_at: datetime


class Document(Saved):
    body: dict[str, Any]


def session(request: Request) -> Iterator[Session]:
    engine = request.app.state.engine
    if engine is None:
        raise StoreError()
    try:
        refusal = None
        with transaction(engine) as db:
            try:
                yield db
            except gov.Refusal as denied:
                refusal = denied
        if refusal:
            raise refusal
    except auth.Denied as error:
        if error.kind not in {"invalid_session", "throttled"}:
            with transaction(engine) as audit:
                auth.event(audit, error.kind, error.user_id)
        raise


DB = Annotated[Session, Depends(session, scope="function")]


def active(request: Request, db: DB, token: SessionCookie) -> auth.Actor:
    return auth.authenticate(
        db,
        token or "",
        request.app.state.settings,
        not (
            request.url.path == "/api/v1/rewind/preview/check"
            or request.url.path.startswith("/api/v1/governance/")
            and (request.method == "GET" or request.url.path.endswith("/simulate"))
        ),
    )


Principal = Annotated[auth.Actor, Depends(active, scope="function")]


def project(actor: auth.Actor) -> Account:
    return Account(
        id=actor.user.id,
        email=actor.user.email or "",
        display_name=actor.user.display_name or "",
        roles=actor.roles,
        permissions=actor.permissions,
    )


def throttle(request: Request, email: str) -> None:
    request.app.state.attempts.check(
        request.client.host if request.client else "local", email
    )


def cookie(request: Request, response: Response, value: str = "") -> None:
    settings = request.app.state.settings
    response.set_cookie(
        COOKIE,
        value,
        httponly=True,
        secure=settings.secure_cookie,
        samesite="strict",
        path="/api/v1",
        max_age=settings.absolute_seconds if value else 0,
    )


@router.post("/auth/register", status_code=202, openapi_extra=WRITE_HEADERS)
def register(data: auth.Registration, request: Request, db: DB) -> None:
    """Accept registration without disclosing whether this address already exists."""
    throttle(request, data.email)
    auth.register(db, data)


@router.post("/auth/login", status_code=204, openapi_extra=WRITE_HEADERS)
def login(data: auth.Credentials, request: Request, response: Response, db: DB) -> None:
    throttle(request, data.email)
    """Set a fresh HttpOnly session cookie on success."""
    token = auth.login(
        db, data, request.app.state.settings, request.cookies.get(COOKIE, "")
    )
    cookie(request, response, token)


@router.get("/auth/me")
def me(request: Request, token: SessionCookie) -> Account | None:
    """Return the current profile, null for a guest or 401 for an invalid cookie."""
    if not token:
        return None
    if request.app.state.engine is None:
        raise StoreError()
    with transaction(request.app.state.engine) as db:
        return project(auth.authenticate(db, token, request.app.state.settings, False))


@router.patch("/users/me", openapi_extra=WRITE_HEADERS)
def update_profile(data: auth.Profile, actor: Principal) -> Account:
    actor.user.display_name = data.display_name
    return project(actor)


@router.post("/users/me/change-password", status_code=204, openapi_extra=WRITE_HEADERS)
def password(
    data: auth.Change, request: Request, response: Response, db: DB, actor: Principal
) -> None:
    throttle(request, actor.user.email or "")
    if not auth.verify(actor.user.password_hash, data.current_password):
        raise auth.Denied(403, "password_failed", actor.user.id)
    if data.current_password == data.password:
        raise auth.Denied(422, "password_failed", actor.user.id)
    actor.user.password_hash = auth.encode(data.password)
    auth.revoke(db, actor.user.id, "password_changed")
    cookie(request, response)


@router.post("/auth/logout", status_code=204, openapi_extra=WRITE_HEADERS)
def logout(request: Request, response: Response, db: DB, actor: Principal) -> None:
    auth.revoke(db, actor.user.id, "logout", actor.session.id)
    cookie(request, response)


@router.post("/auth/logout-all", status_code=204, openapi_extra=WRITE_HEADERS)
def logout_all(request: Request, response: Response, db: DB, actor: Principal) -> None:
    auth.revoke(db, actor.user.id, "logout_all")
    cookie(request, response)


@router.get("/auth/sessions")
def devices(db: DB, actor: Principal) -> list[Device]:
    now = datetime.now(UTC)
    rows = db.scalars(
        select(LoginSession)
        .where(
            LoginSession.user_id == actor.user.id,
            LoginSession.revoked_at.is_(None),
            LoginSession.idle_until > now,
            LoginSession.expires_at > now,
        )
        .order_by(LoginSession.created_at.desc())
    )
    return [
        Device.model_validate({**vars(row), "current": row.id == actor.session.id})
        for row in rows
    ]


@router.delete(
    "/auth/sessions/{session_id}", status_code=204, openapi_extra=WRITE_HEADERS
)
def remove(
    session_id: UUID, request: Request, response: Response, db: DB, actor: Principal
) -> None:
    auth.revoke(db, actor.user.id, "session_revoked", session_id)
    if actor.session.id == session_id:
        cookie(request, response)


@router.get("/auth/events")
def history(db: DB, actor: Principal) -> list[Event]:
    rows = db.scalars(
        select(AuthEvent)
        .where(AuthEvent.user_id == actor.user.id)
        .order_by(AuthEvent.created_at.desc())
        .limit(30)
    )
    return [Event.model_validate(row, from_attributes=True) for row in rows]


@router.get("/admin/events")
def review(db: DB, actor: Principal) -> list[Event]:
    actor.require("events.review", "administrator")
    rows = db.scalars(select(AuthEvent).order_by(AuthEvent.created_at.desc()).limit(50))
    return [Event.model_validate(row, from_attributes=True) for row in rows]


def check_skill(
    db: Session,
    actor: auth.Actor,
    action: Literal["core.read", "core.revise"],
    key: UUID | None,
) -> None:
    owned = (
        key is None
        or db.scalar(
            select(Skill.id).where(Skill.id == key, Skill.owner_id == actor.user.id)
        )
        is not None
    )
    gov.check(db, actor, action, owned=owned)


@router.get("/skills")
def library(db: DB, actor: Principal) -> list[Saved]:
    gov.check(db, actor, "core.read")
    query = (
        select(Revision)
        .join(Skill)
        .where(Skill.owner_id == actor.user.id)
        .ext(distinct_on(Revision.skill_id))
        .order_by(Revision.skill_id, Revision.revision.desc())
    )
    return [
        Saved.model_validate(row, from_attributes=True) for row in db.scalars(query)
    ]


@router.get("/skills/{skill_id}")
def detail(skill_id: UUID, db: DB, actor: Principal) -> Document:
    check_skill(db, actor, "core.read", skill_id)
    row = skills.latest(db, actor.user.id, skill_id)
    if not row:
        gov.refuse(db, actor.user.id, "core.read", "SCOPE", 404)
    return Document.model_validate(row, from_attributes=True)


@router.get("/skills/{skill_id}/revisions")
def versions(skill_id: UUID, db: DB, actor: Principal) -> list[Document]:
    check_skill(db, actor, "core.read", skill_id)
    rows = skills.history(db, actor.user.id, skill_id)
    if not rows:
        gov.refuse(db, actor.user.id, "core.read", "SCOPE", 404)
    return [Document.model_validate(row, from_attributes=True) for row in rows]


def persist(db: Session, actor: auth.Actor, raw: bytes, key: UUID | None) -> Document:
    check_skill(db, actor, "core.revise", key)
    try:
        doc = validate(raw)
        if key is None and doc["revision"] == 1:
            # Assign a local identity so portable UUID collisions cannot reveal other owners.
            doc["skillId"] = str(uuid4())
            raw = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
        elif key is None or str(key) != doc["skillId"] or doc["revision"] == 1:
            raise ValueError()
        row = skills.save(db, actor.user.id, raw)
    except ValueError:
        raise auth.Denied(422, "invalid_skill", actor.user.id) from None
    return Document.model_validate(row, from_attributes=True)


@router.post("/skills", status_code=201, openapi_extra=WRITE_HEADERS)
def create_skill(
    request: Request, db: DB, actor: Principal, document: dict[str, Any]
) -> Document:
    """Import a closed revision-one .aegis 1.0 document and issue a private local ID."""
    return persist(db, actor, request.state.raw, None)


@router.post(
    "/skills/{skill_id}/revisions", status_code=201, openapi_extra=WRITE_HEADERS
)
def revise(
    skill_id: UUID, request: Request, db: DB, actor: Principal, document: dict[str, Any]
) -> Document:
    return persist(db, actor, request.state.raw, skill_id)
