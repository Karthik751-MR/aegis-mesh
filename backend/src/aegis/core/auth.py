"""Core identity policy and server-side session lifecycle."""

import secrets
from collections import deque
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from threading import BoundedSemaphore, Lock
from time import monotonic
from uuid import UUID, uuid4

from aegis.config import Settings
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError
from email_validator import validate_email
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db.models import AuthEvent, LoginSession, Membership, RolePermission, User

HASHER = PasswordHasher(type=Type.ID, memory_cost=65536, time_cost=3, parallelism=1)
DUMMY = HASHER.hash(secrets.token_urlsafe(32))
SLOTS = BoundedSemaphore(2)


def encode(password: SecretStr) -> str:
    with SLOTS:
        return HASHER.hash(password.get_secret_value())


def verify(stored: str | None, password: SecretStr) -> bool:
    try:
        with SLOTS:
            return HASHER.verify(stored or DUMMY, password.get_secret_value()) and bool(
                stored
            )
    except (VerificationError, InvalidHashError):
        return False


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class Credentials(Input):
    email: str = Field(max_length=254)
    password: SecretStr = Field(min_length=1, max_length=256, repr=False)

    @field_validator("email")
    @classmethod
    def normalize(cls, value: str) -> str:
        result = validate_email(
            value.strip(), allow_smtputf8=False, check_deliverability=False
        )
        if result.ascii_email is None:
            raise ValueError("Invalid email")
        return result.ascii_email.lower()


class Profile(Input):
    display_name: str = Field(min_length=1, max_length=80)

    @field_validator("display_name")
    @classmethod
    def clean(cls, value: str) -> str:
        if not value.strip() or not value.isprintable():
            raise ValueError("Invalid display name")
        return value.strip()


class Registration(Profile, Credentials):
    password: SecretStr = Field(min_length=15, max_length=256, repr=False)


class Change(Input):
    current_password: SecretStr = Field(min_length=1, max_length=256, repr=False)
    password: SecretStr = Field(min_length=15, max_length=256, repr=False)


class Denied(Exception):
    def __init__(self, status: int, kind: str = "denied", user_id: UUID | None = None):
        super().__init__(kind)
        self.status = status
        self.kind = kind
        self.user_id = user_id


class Attempts:
    """Single-process sliding windows. Never store raw email or forwarded headers."""

    def __init__(self) -> None:
        self.lock = Lock()
        self.windows: dict[str, deque[float]] = {}

    def check(self, source: str, email: str) -> None:
        with self.lock:
            now = monotonic()
            for key, window in list(self.windows.items()):
                while window and window[0] <= now - 60:
                    window.popleft()
                if not window:
                    del self.windows[key]
            for key, limit in (
                ("source:" + source, 60),
                ("account:" + digest(email), 10),
            ):
                if len(self.windows) >= 4096 and key not in self.windows:
                    raise Denied(429, "throttled")
                entries = self.windows.setdefault(key, deque())
                if len(entries) >= limit:
                    raise Denied(429, "throttled")
                entries.append(now)


def event(db: Session, kind: str, user_id: UUID | None) -> None:
    db.add(AuthEvent(kind=kind, user_id=user_id))


def register(db: Session, data: Registration, admin: bool = False) -> None:
    hashed = encode(data.password)
    uid = db.scalar(
        insert(User)
        .values(
            handle="u" + uuid4().hex,
            email=data.email,
            display_name=data.display_name,
            password_hash=hashed,
            active=True,
        )
        .on_conflict_do_nothing(index_elements=[User.email])
        .returning(User.id)
    )
    if uid is None:
        if admin:
            raise Denied(409, "registration_failed")
        event(db, "registration_duplicate", None)
        return
    db.add(Membership(user_id=uid, role="administrator" if admin else "viewer"))
    event(db, "admin_bootstrap" if admin else "registration", uid)


def digest(value: str) -> str:
    return sha256(value.encode()).hexdigest()


def revoke(
    db: Session, user_id: UUID, reason: str, session_id: UUID | None = None
) -> None:
    stmt = update(LoginSession).where(
        LoginSession.user_id == user_id, LoginSession.revoked_at.is_(None)
    )
    if session_id:
        stmt = stmt.where(LoginSession.id == session_id)
    changed = db.scalar(
        stmt.values(revoked_at=datetime.now(UTC), reason=reason).returning(
            LoginSession.id
        )
    )
    if changed is None and session_id:
        raise Denied(404, user_id=user_id)
    event(db, reason, user_id)


def login(db: Session, data: Credentials, settings: Settings, old: str) -> str:
    user = db.scalar(select(User).where(User.email == data.email).with_for_update())
    if (
        not verify(user.password_hash if user else None, data.password)
        or not user
        or not user.active
    ):
        raise Denied(401, "login_failed", user.id if user else None)
    if user.password_hash and HASHER.check_needs_rehash(user.password_hash):
        user.password_hash = encode(data.password)
    now = datetime.now(UTC)
    if old:
        db.execute(
            update(LoginSession)
            .where(
                LoginSession.digest == digest(old), LoginSession.revoked_at.is_(None)
            )
            .values(revoked_at=now, reason="rotated")
        )
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            user_id=user.id,
            digest=digest(token),
            last_activity=now,
            idle_until=now + timedelta(seconds=settings.idle_seconds),
            expires_at=now + timedelta(seconds=settings.absolute_seconds),
        )
    )
    event(db, "login", user.id)
    return token


@dataclass
class Actor:
    user: User
    session: LoginSession
    roles: list[str]
    permissions: list[str]

    def require(self, permission: str, role: str | None = None) -> None:
        if permission not in self.permissions or (role and role not in self.roles):
            raise Denied(403, user_id=self.user.id)


def authenticate(db: Session, token: str, settings: Settings, touch: bool) -> Actor:
    if len(token) != 43:
        raise Denied(401, "invalid_session")
    key = digest(token)
    uid = db.scalar(select(LoginSession.user_id).where(LoginSession.digest == key))
    if not uid:
        raise Denied(401, "invalid_session")
    user = db.get(User, uid, with_for_update=True)
    current = db.scalar(select(LoginSession).where(LoginSession.digest == key))
    now = datetime.now(UTC)
    if (
        not user
        or not user.active
        or not current
        or current.revoked_at
        or min(current.idle_until, current.expires_at) <= now
    ):
        raise Denied(401, "invalid_session")
    if touch and (now - current.last_activity).total_seconds() >= 60:
        current.last_activity = now
        current.idle_until = min(
            current.expires_at, now + timedelta(seconds=settings.idle_seconds)
        )
    roles = list(
        db.scalars(
            select(Membership.role)
            .where(Membership.user_id == uid)
            .order_by(Membership.role)
        )
    )
    permissions = list(
        db.scalars(
            select(RolePermission.permission)
            .where(RolePermission.role.in_(roles))
            .distinct()
            .order_by(RolePermission.permission)
        )
    )
    return Actor(user, current, roles, permissions)
