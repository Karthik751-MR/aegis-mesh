"""Trusted resource binding, transactional authorization and lifecycle transitions."""

import json
from datetime import UTC, datetime, timedelta
from enum import StrEnum
from typing import Literal, Never
from uuid import UUID, uuid4

from pydantic import Field, SecretStr
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from . import auth
from .db import skills
from .db.models import (
    Consent,
    GovernanceEvent,
    LoginSession,
    Membership,
    PolicyRevision,
    RolePermission,
    Skill,
    User,
)
from .db.models import GovernanceRequest as Ticket
from .policy import (
    BROWSER,
    CAMERA,
    CONSENT,
    DRAFT,
    MANAGE,
    MARKERS,
    OWN,
    PREVIEW,
    REVIEW,
    RULES,
    Closed,
    Decision,
    Facts,
    Policy,
    Verdict,
    deny,
    evaluate,
)

OPEN = ("PENDING", "APPROVED", "CONSENTED")


class State(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    CONSENTED = "CONSENTED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    CONSUMED = "CONSUMED"
    EXPIRED = "EXPIRED"
    INVALIDATED = "INVALIDATED"


class PreviewScope(Closed):
    """Internal only. A fresh opaque browser attempt, never a camera identifier."""

    attempt: UUID
    action: Literal["rewind.preview", "rewind.markers"] = "rewind.preview"
    skill_id: None = None


class Proposal(Closed):
    action: Literal["core.review_draft", "ghost.observe", "rewind.camera"]
    skill_id: UUID | None = None


class PolicyEdit(Closed):
    expected_version: int = Field(ge=1, strict=True)
    enabled: bool = Field(strict=True)
    max_count: int = Field(ge=1, le=1000, strict=True)
    password: SecretStr = Field(min_length=1, max_length=256, repr=False)


class InitialOverride(PolicyEdit):
    action: str = Field(max_length=48)
    expected_version: Literal[1] = 1


class Choice(Closed):
    request_id: UUID
    decision: Literal["grant", "deny"]
    mode: Literal["once", "session"] = "once"


class Summary(Closed):
    id: UUID
    actor_id: UUID
    reviewer_id: UUID | None
    module: str
    action: str
    purpose: str
    resource: str
    resource_id: UUID
    resource_version: int
    policy_version: int
    reversible: bool
    sensitivity: str
    state: State
    created_at: datetime
    expires_at: datetime
    decided_at: datetime | None
    consent: str | None
    mode: str | None
    consent_created_at: datetime | None
    consent_until: datetime | None
    current_session: bool
    permission: str
    resource_owner: UUID
    count: Literal[1] = 1
    requires_consent: bool
    requires_approval: bool
    revoked_at: datetime | None
    verdict: Verdict


class Refusal(auth.Denied):
    """A decision with no business mutation. Commit only lifecycle and audit facts."""


def now() -> datetime:
    return datetime.now(UTC)


def audit(
    db: Session,
    uid: UUID,
    action: str,
    kind: str,
    decision: str,
    reason: str,
    version: int,
    request: Ticket | None = None,
    correlation: UUID | None = None,
) -> None:
    db.add(
        GovernanceEvent(
            created_at=now(),
            actor_id=uid,
            owner_id=request.actor_id if request else uid,
            action=action if action in RULES else "unknown",
            kind=kind,
            decision=decision,
            reason=reason,
            policy_version=version,
            correlation_id=request.id if request else correlation or uuid4(),
        )
    )


def refuse(
    db: Session,
    uid: UUID,
    action: str,
    reason: str,
    status: int = 403,
    version: int = 1,
    request: Ticket | None = None,
) -> Never:
    audit(db, uid, action, "denied", "DENY", reason, version, request)
    raise Refusal(status, "governance_denied", uid)


def policy(db: Session, action: str) -> Policy | None:
    rule = RULES.get(action)
    if not rule:
        return None
    # Serialize revisions against checks through commit, including the first override.
    db.execute(text("SELECT pg_advisory_xact_lock_shared(243100)"))
    row = db.scalar(
        select(PolicyRevision)
        .where(PolicyRevision.action == action)
        .order_by(PolicyRevision.version.desc())
        .limit(1)
    )
    return (
        Policy(
            rule=rule, version=row.version, enabled=row.enabled, max_count=row.max_count
        )
        if row
        else Policy(rule=rule)
    )


def check(
    db: Session,
    actor: auth.Actor,
    action: str,
    *,
    owned: bool = True,
    verified: bool = False,
    record: bool = True,
    correlation: UUID | None = None,
) -> int:
    current = policy(db, action)
    verdict = evaluate(
        Facts(
            action=action,
            roles=tuple(actor.roles),
            permissions=tuple(actor.permissions),
            owned=owned,
            scoped=True,
            verified=verified,
        ),
        current,
    )
    version = current.version if current else 0
    if verdict.decision != Decision.ALLOW:
        refuse(
            db, actor.user.id, action, verdict.reason, 403 if owned else 404, version
        )
    if record:
        audit(
            db,
            actor.user.id,
            action,
            "evaluated",
            verdict.decision,
            verdict.reason,
            version,
            correlation=correlation,
        )
    return version


def revise_policy(
    db: Session, actor: auth.Actor, action: str, edit: PolicyEdit
) -> Policy:
    uid = actor.user.id
    if MANAGE not in actor.permissions or "administrator" not in actor.roles:
        refuse(db, uid, "core.manage", "PERMISSION")
    verified = auth.verify(actor.user.password_hash, edit.password)
    db.execute(text("SELECT pg_advisory_xact_lock(243100)"))
    check(
        db,
        actor,
        "core.manage",
        verified=verified,
    )
    old = policy(db, action)
    if old is None or not old.rule.editable:
        refuse(db, uid, action, "BASELINE_LOCKED")
    if old.version != edit.expected_version:
        refuse(db, uid, action, "STALE", 409, old.version)
    new = Policy(
        rule=old.rule,
        version=old.version + 1,
        enabled=edit.enabled,
        max_count=edit.max_count,
    )
    db.add(
        PolicyRevision(
            action=action,
            version=new.version,
            enabled=new.enabled,
            max_count=new.max_count,
            editor_id=uid,
        )
    )
    audit(db, uid, action, "policy_revised", "ALLOW", "REAUTHENTICATED", new.version)
    return new


def permissions(db: Session, uid: UUID) -> tuple[tuple[str, ...], tuple[str, ...]]:
    if not db.scalar(select(User.active).where(User.id == uid)):
        return (), ()
    roles = tuple(db.scalars(select(Membership.role).where(Membership.user_id == uid)))
    grants = tuple(
        db.scalars(
            select(RolePermission.permission).where(RolePermission.role.in_(roles))
        )
    )
    return roles, grants


def reviewer(db: Session, uid: UUID) -> UUID | None:
    return db.scalar(
        select(User.id)
        .join(Membership)
        .join(RolePermission, RolePermission.role == Membership.role)
        .where(
            User.active,
            User.id != uid,
            Membership.role.in_(RULES["core.review"].roles),
            RolePermission.permission == REVIEW,
        )
        .order_by(User.id)
        .limit(1)
    )


def binding(ticket: Ticket, content: str) -> str:
    # No raw parameters, device data, private names or document contents are retained.
    return auth.digest(
        json.dumps(
            [
                str(ticket.id),
                str(ticket.actor_id),
                str(ticket.session_id),
                str(ticket.reviewer_id),
                ticket.action,
                str(ticket.resource_id),
                ticket.resource_version,
                content,
                ticket.policy_version,
                ticket.expires_at.isoformat(),
                RULES[ticket.action].model_dump(),
            ],
            sort_keys=True,
        )
    )


def marker_binding(db: Session) -> str | None:
    versions = []
    for action in (PREVIEW, "rewind.analyze", "rewind.reference"):
        gate = policy(db, action)
        if not gate or not gate.enabled:
            return None
        versions.append((action, gate.version))
    return json.dumps(versions)


def open_request(
    db: Session, actor: auth.Actor, data: Proposal | PreviewScope
) -> Ticket:
    uid = actor.user.id
    current = policy(db, data.action)
    if (
        current is None
        or OWN not in actor.permissions
        or CONSENT not in actor.permissions
    ):
        refuse(db, uid, data.action, "PERMISSION")
    verdict = evaluate(
        Facts(
            action=data.action,
            roles=tuple(actor.roles),
            permissions=tuple(actor.permissions),
            owned=True,
            scoped=True,
        ),
        current,
    )
    if verdict.decision == Decision.DENY:
        refuse(db, uid, data.action, verdict.reason, 403, current.version)
    assigned = None
    resource = uid
    number = 1
    content = "personal-session"
    if isinstance(data, PreviewScope):
        gate = policy(db, CAMERA)
        if not gate or not gate.enabled:
            refuse(db, uid, data.action, "CAMERA_DISABLED", 403, current.version)
        if data.action == MARKERS:
            binding_versions = marker_binding(db)
            if not binding_versions:
                refuse(db, uid, MARKERS, "ANALYSIS_DISABLED", 403, current.version)
            content = binding_versions
        resource, number = data.attempt, gate.version
    elif data.action == DRAFT:
        if not db.scalar(
            select(Skill.id)
            .where(
                Skill.owner_id == uid,
                Skill.id == data.skill_id,
                Skill.status == "draft",
            )
            .with_for_update(read=True)
        ):
            refuse(db, uid, data.action, "SCOPE", 404, current.version)
        revision = skills.latest(db, uid, data.skill_id) if data.skill_id else None
        if not revision:
            refuse(db, uid, data.action, "SCOPE", 404, current.version)
        assigned = reviewer(db, uid)
        if assigned is None:
            refuse(db, uid, data.action, "NO_REVIEWER", 409, current.version)
        resource, number, content = (
            revision.skill_id,
            revision.revision,
            revision.digest,
        )
    elif data.skill_id is not None:
        refuse(db, uid, data.action, "INVALID_SCOPE", 422, current.version)
    ticket = Ticket(
        id=uuid4(),
        actor_id=uid,
        session_id=actor.session.id,
        reviewer_id=assigned,
        action=data.action,
        resource_id=resource,
        resource_version=number,
        policy_version=current.version,
        state="PENDING",
        expires_at=min(
            actor.session.expires_at, now() + timedelta(minutes=10 if assigned else 2)
        ),
    )
    ticket.scope_digest = binding(ticket, content)
    db.add(ticket)
    db.flush()
    audit(
        db,
        uid,
        ticket.action,
        "requested",
        verdict.decision,
        verdict.reason,
        current.version,
        ticket,
    )
    audit(
        db,
        uid,
        ticket.action,
        "evaluated",
        verdict.decision,
        verdict.reason,
        current.version,
        ticket,
    )
    return ticket


def locked(db: Session, actor: auth.Actor, key: UUID) -> Ticket:
    row = db.scalar(
        select(Ticket)
        .where(Ticket.id == key)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if row is None or actor.user.id not in (row.actor_id, row.reviewer_id):
        refuse(db, actor.user.id, "core.review", "SCOPE", 404)
    if actor.user.id != row.actor_id:
        check(db, actor, "core.review", record=False)
    return row


def transition(db: Session, uid: UUID, t: Ticket, state: State, reason: str) -> None:
    permitted = {
        "PENDING": {State.APPROVED, State.REJECTED, State.CONSENTED, State.CANCELLED},
        "APPROVED": {State.CONSUMED, State.CANCELLED},
        "CONSENTED": {State.CANCELLED},
    }
    if t.state not in OPEN or (
        state not in permitted[t.state]
        and state not in (State.INVALIDATED, State.EXPIRED)
    ):
        refuse(db, uid, t.action, "TERMINAL", 409, t.policy_version, t)
    t.state = state
    if state in (State.APPROVED, State.REJECTED):
        t.decided_at = now()
    grant = db.get(Consent, t.id)
    if grant and grant.state == "GRANTED" and state not in OPEN:
        grant.state = (
            state.value if state in (State.CONSUMED, State.EXPIRED) else "INVALIDATED"
        )
    audit(
        db,
        uid,
        t.action,
        "request_" + state.lower(),
        state,
        reason,
        t.policy_version,
        t,
    )


def refresh(db: Session, uid: UUID, t: Ticket) -> Verdict:
    if t.state not in OPEN:
        return deny(t.state, "This request is closed.")
    current = policy(db, t.action)
    moment = now()
    grant = db.get(Consent, t.id)
    if t.expires_at <= moment or (grant and grant.expires_at <= moment):
        transition(db, uid, t, State.EXPIRED, "TIMEOUT")
        return deny("EXPIRED", "The request or consent has expired.")
    session = (
        db.get(LoginSession, t.session_id, populate_existing=True)
        if t.session_id
        else None
    )
    valid = bool(
        session
        and session.user_id == t.actor_id
        and not session.revoked_at
        and min(session.idle_until, session.expires_at) > moment
    )
    roles, perms = permissions(db, t.actor_id)
    valid = (
        valid
        and OWN in perms
        and CONSENT in perms
        and bool(current and current.version == t.policy_version)
    )
    content = "personal-session"
    if t.action == MARKERS:
        content = marker_binding(db) or ""
        valid = valid and bool(content)
    if t.action in (PREVIEW, MARKERS):
        gate = policy(db, CAMERA)
        valid = valid and bool(
            gate and gate.enabled and gate.version == t.resource_version
        )
    if t.action == DRAFT:
        skill = db.scalar(
            select(Skill)
            .where(Skill.id == t.resource_id, Skill.owner_id == t.actor_id)
            .with_for_update(read=True)
            .execution_options(populate_existing=True)
        )
        latest = skills.latest(db, t.actor_id, t.resource_id)
        valid = valid and bool(
            skill
            and skill.status == "draft"
            and latest
            and latest.revision == t.resource_version
        )
        content = latest.digest if latest else ""
        rr, rp = permissions(db, t.reviewer_id) if t.reviewer_id else ((), ())
        valid = (
            valid
            and REVIEW in rp
            and bool(set(rr).intersection(RULES["core.review"].roles))
        )
    valid = valid and t.action in RULES and t.scope_digest == binding(t, content)
    if session and min(t.expires_at, session.idle_until, session.expires_at) <= now():
        transition(db, uid, t, State.EXPIRED, "TIMEOUT")
        return deny("EXPIRED", "The review window ended.")
    if not valid:
        transition(db, uid, t, State.INVALIDATED, "STALE_SCOPE")
        return deny("INVALIDATED", "Resource, policy, session or permissions changed.")
    result = evaluate(
        Facts(
            action=t.action,
            roles=roles,
            permissions=perms,
            owned=True,
            scoped=True,
            approved=t.state == "APPROVED",
            consent=bool(grant and grant.state == "GRANTED"),
        ),
        current,
    )
    if result.decision == Decision.DENY and result.reason != "UNAVAILABLE":
        transition(db, uid, t, State.INVALIDATED, result.reason)
    return result


def summarize(db: Session, actor: auth.Actor, t: Ticket) -> Summary:
    result = refresh(db, actor.user.id, t)
    grant = db.get(Consent, t.id)
    rule = RULES[t.action]
    return Summary(
        id=t.id,
        actor_id=t.actor_id,
        reviewer_id=t.reviewer_id,
        module=rule.module,
        action=t.action,
        purpose=rule.name,
        resource=rule.resource,
        resource_id=t.resource_id,
        resource_version=t.resource_version,
        policy_version=t.policy_version,
        reversible=rule.reversible,
        sensitivity=rule.sensitivity,
        state=State(t.state),
        created_at=t.created_at,
        expires_at=t.expires_at,
        decided_at=t.decided_at,
        consent=grant.state if grant else None,
        mode=grant.mode if grant else None,
        consent_created_at=grant.created_at if grant else None,
        current_session=t.session_id == actor.session.id,
        permission=rule.permission,
        resource_owner=t.actor_id,
        requires_consent=rule.consent,
        requires_approval=rule.approval,
        consent_until=grant.expires_at if grant else None,
        revoked_at=grant.revoked_at if grant else None,
        verdict=result,
    )


def after_decision(db: Session, actor: auth.Actor, t: Ticket) -> Summary:
    summary = summarize(db, actor, t)
    audit(
        db,
        actor.user.id,
        t.action,
        "evaluated",
        summary.verdict.decision,
        summary.verdict.reason,
        t.policy_version,
        t,
    )
    return summary


def decide(
    db: Session,
    actor: auth.Actor,
    key: UUID,
    operation: Literal["approve", "reject", "cancel"],
) -> Summary:
    t = locked(db, actor, key)
    uid = actor.user.id
    if operation == "cancel":
        if uid != t.actor_id:
            refuse(db, uid, t.action, "NOT_OWNER", 403, t.policy_version, t)
        target = State.CANCELLED
    else:
        if uid == t.actor_id or t.reviewer_id != uid:
            refuse(db, uid, t.action, "INDEPENDENT_REVIEW", 403, t.policy_version, t)
        target = State.APPROVED if operation == "approve" else State.REJECTED
    refresh(db, uid, t)
    transition(db, uid, t, target, "HUMAN_DECISION")
    return after_decision(db, actor, t)


def consent(db: Session, actor: auth.Actor, data: Choice) -> Summary:
    uid = actor.user.id
    t = locked(db, actor, data.request_id)
    if (
        uid != t.actor_id
        or actor.session.id != t.session_id
        or CONSENT not in actor.permissions
    ):
        refuse(db, uid, t.action, "CONSENT_OWNER", 403, t.policy_version, t)
    refresh(db, uid, t)
    if t.state not in OPEN or db.get(Consent, t.id) is not None:
        refuse(db, uid, t.action, "CLOSED_CONSENT", 409, t.policy_version, t)
    if data.mode == "session" and t.action != BROWSER:
        refuse(db, uid, t.action, "ONCE_ONLY", 422, t.policy_version, t)
    state = "GRANTED" if data.decision == "grant" else "DENIED"
    db.add(
        Consent(request_id=t.id, mode=data.mode, state=state, expires_at=t.expires_at)
    )
    audit(
        db,
        uid,
        t.action,
        "consent_" + state.lower(),
        state,
        "EXPLICIT",
        t.policy_version,
        t,
    )
    if state == "DENIED":
        transition(db, uid, t, State.INVALIDATED, "CONSENT_DENIED")
    elif t.action != DRAFT:
        transition(db, uid, t, State.CONSENTED, "PERSONAL_CONSENT")
    return after_decision(db, actor, t)


def revoke(db: Session, actor: auth.Actor, key: UUID) -> Summary:
    t = locked(db, actor, key)
    uid = actor.user.id
    if uid != t.actor_id:
        refuse(db, uid, t.action, "NOT_OWNER", 403, t.policy_version, t)
    refresh(db, uid, t)
    grant = db.get(Consent, key)
    if grant is None or grant.state != "GRANTED":
        refuse(db, uid, t.action, "CLOSED_CONSENT", 409, t.policy_version, t)
    grant.state = "REVOKED"
    grant.revoked_at = now()
    audit(
        db,
        uid,
        t.action,
        "consent_revoked",
        "REVOKED",
        "OWNER_REVOKED",
        t.policy_version,
        t,
    )
    transition(db, uid, t, State.INVALIDATED, "CONSENT_REVOKED")
    return summarize(db, actor, t)


def consume(db: Session, actor: auth.Actor, key: UUID, expected: Proposal) -> bool:
    """Internal only. Consume a private review receipt, never a device grant."""
    t = locked(db, actor, key)
    uid = actor.user.id
    if t.actor_id != uid or t.session_id != actor.session.id:
        refuse(db, uid, t.action, "SESSION_SCOPE", 403, t.policy_version, t)
    result = refresh(db, uid, t)
    if t.state in OPEN and (
        expected.action != t.action
        or expected.skill_id != (t.resource_id if t.action == DRAFT else None)
    ):
        transition(db, uid, t, State.INVALIDATED, "CHANGED")
        return False
    if t.action != DRAFT or result.decision != Decision.ALLOW or t.state != "APPROVED":
        audit(
            db,
            uid,
            t.action,
            "consumption_refused",
            "DENY",
            result.reason,
            t.policy_version,
            t,
        )
        return False
    transition(db, uid, t, State.CONSUMED, "SINGLE_USE")
    return True


def observation_consent(
    db: Session, actor: auth.Actor, key: UUID, expected: Proposal
) -> bool:
    """Check continuing session consent only. One-time grants cannot be reused here. Never authorizes an adapter or starts capture."""
    t = locked(db, actor, key)
    if (
        t.actor_id != actor.user.id
        or t.session_id != actor.session.id
        or expected.action != t.action
        or expected.skill_id is not None
        or t.action == DRAFT
    ):
        return False
    result = refresh(db, actor.user.id, t)
    grant = db.get(Consent, key)
    return bool(
        t.state == "CONSENTED"
        and result.reason == "UNAVAILABLE"
        and grant
        and grant.state == "GRANTED"
        and grant.mode == "session"
        and grant.expires_at > now()
    )
