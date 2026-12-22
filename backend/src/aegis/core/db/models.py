"""Core identities and immutable skill documents."""

from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    MetaData,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "pk": "pk_%(table_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
        }
    )


class Created:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class User(Created, Base):
    __tablename__ = "users"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    handle: Mapped[str] = mapped_column(String(48), unique=True)
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    display_name: Mapped[str | None] = mapped_column(String(80))
    password_hash: Mapped[str | None] = mapped_column(String(256))
    active: Mapped[bool] = mapped_column(server_default="false")
    __table_args__ = (
        CheckConstraint("email IS NULL OR email=lower(email)", name="canonical"),
        CheckConstraint(
            "NOT active OR (email IS NOT NULL AND display_name IS NOT NULL AND password_hash IS NOT NULL)",
            name="credentials",
        ),
        CheckConstraint("handle ~ '^[a-z][a-z0-9_]{0,47}$'", name="handle"),
    )


class Role(Base):
    __tablename__ = "roles"
    name: Mapped[str] = mapped_column(String(32), primary_key=True)
    __table_args__ = (
        CheckConstraint("name IN ('viewer','operator','administrator')", name="known"),
    )


class Membership(Created, Base):
    __tablename__ = "user_roles"
    user_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    role: Mapped[str] = mapped_column(
        ForeignKey("roles.name", ondelete="RESTRICT"), primary_key=True
    )
    __table_args__ = (Index("ix_membership_role", "role"),)


class Skill(Created, Base):
    __tablename__ = "skills"
    id: Mapped[UUID] = mapped_column(primary_key=True)
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    status: Mapped[str] = mapped_column(String(16), server_default="draft")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    __table_args__ = (
        CheckConstraint("status IN ('draft','archived')", name="status"),
        Index("ix_skills_owner_updated", "owner_id", "updated_at"),
    )


class Revision(Created, Base):
    __tablename__ = "skill_revisions"
    skill_id: Mapped[UUID] = mapped_column(
        ForeignKey("skills.id", ondelete="RESTRICT"), primary_key=True
    )
    revision: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(180))
    description: Mapped[str] = mapped_column(String(180))
    environment: Mapped[str] = mapped_column(String(32))
    schema_version: Mapped[str] = mapped_column(String(16))
    digest: Mapped[str] = mapped_column(String(64))
    body: Mapped[dict[str, Any]] = mapped_column(JSONB)
    __table_args__ = (
        CheckConstraint("revision > 0", name="positive"),
        CheckConstraint("schema_version = '1.0'", name="version"),
        CheckConstraint(
            "environment IN ('ghost_demo','rewind_board','echo_workspace')",
            name="environment",
        ),
        CheckConstraint("digest ~ '^[0-9a-f]{64}$'", name="digest"),
        CheckConstraint(
            """jsonb_typeof(body) = 'object' AND body @> jsonb_build_object(
          'skillId',skill_id::text,'revision',revision,'name',name,'description',description,
          'environment',environment,'schemaVersion',schema_version)
          AND body ? 'verification' AND jsonb_typeof(body->'verification')='array'
          AND jsonb_array_length(body->'verification') > 0""",
            name="metadata",
        ),
    )


class RolePermission(Base):
    __tablename__ = "role_permissions"
    role: Mapped[str] = mapped_column(
        ForeignKey("roles.name", ondelete="RESTRICT"), primary_key=True
    )
    permission: Mapped[str] = mapped_column(String(40), primary_key=True)


class LoginSession(Created, Base):
    __tablename__ = "login_sessions"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    digest: Mapped[str] = mapped_column(String(64), unique=True)
    last_activity: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    idle_until: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reason: Mapped[str | None] = mapped_column(String(32))
    __table_args__ = (
        Index("ix_sessions_user", "user_id", "revoked_at"),
        Index("ix_sessions_expiry", "idle_until"),
        CheckConstraint("idle_until <= expires_at", name="lifetime"),
        CheckConstraint("(revoked_at IS NULL) = (reason IS NULL)", name="revocation"),
    )


class AuthEvent(Created, Base):
    __tablename__ = "auth_events"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    user_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    kind: Mapped[str] = mapped_column(String(40))
    __table_args__ = (Index("ix_auth_events_user", "user_id", "created_at"),)


class PolicyRevision(Created, Base):
    __tablename__ = "policy_revisions"
    action: Mapped[str] = mapped_column(String(48), primary_key=True)
    version: Mapped[int] = mapped_column(primary_key=True)
    enabled: Mapped[bool]
    max_count: Mapped[int]
    editor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    __table_args__ = (
        CheckConstraint("version > 1 AND max_count BETWEEN 1 AND 1000", name="limits"),
    )


class GovernanceRequest(Created, Base):
    __tablename__ = "governance_requests"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    reviewer_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    session_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("login_sessions.id", ondelete="SET NULL")
    )
    action: Mapped[str] = mapped_column(String(48))
    resource_id: Mapped[UUID]
    resource_version: Mapped[int]
    policy_version: Mapped[int]
    scope_digest: Mapped[str] = mapped_column(String(64))
    state: Mapped[str] = mapped_column(String(16))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        Index("ix_requests_actor", "actor_id", "created_at"),
        Index("ix_requests_reviewer", "reviewer_id", "state"),
        CheckConstraint("actor_id <> reviewer_id", name="independent"),
        CheckConstraint(
            "state IN ('PENDING','CONSENTED','APPROVED','REJECTED','CANCELLED','CONSUMED','INVALIDATED','EXPIRED')",
            name="state",
        ),
        CheckConstraint("resource_version > 0 AND policy_version > 0", name="versions"),
    )


class Consent(Created, Base):
    __tablename__ = "consents"
    request_id: Mapped[UUID] = mapped_column(
        ForeignKey("governance_requests.id", ondelete="RESTRICT"), primary_key=True
    )
    mode: Mapped[str] = mapped_column(String(12))
    state: Mapped[str] = mapped_column(String(16))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    __table_args__ = (
        CheckConstraint("mode IN ('once','session')", name="mode"),
        CheckConstraint(
            "state IN ('GRANTED','DENIED','REVOKED','EXPIRED','CONSUMED','INVALIDATED')",
            name="state",
        ),
    )


class GovernanceEvent(Created, Base):
    __tablename__ = "governance_events"
    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    correlation_id: Mapped[UUID]
    actor_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    action: Mapped[str] = mapped_column(String(48))
    kind: Mapped[str] = mapped_column(String(40))
    decision: Mapped[str] = mapped_column(String(24))
    reason: Mapped[str] = mapped_column(String(48))
    policy_version: Mapped[int]
    __table_args__ = (
        Index("ix_events_owner", "owner_id", "created_at"),
        Index("ix_events_correlation", "correlation_id"),
    )
