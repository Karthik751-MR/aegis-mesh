"""Core governance and scoped approvals

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-22 12:11:20.844005

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "governance_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("correlation_id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column("action", sa.String(length=48), nullable=False),
        sa.Column("kind", sa.String(length=40), nullable=False),
        sa.Column("decision", sa.String(length=24), nullable=False),
        sa.Column("reason", sa.String(length=48), nullable=False),
        sa.Column("policy_version", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name=op.f("fk_governance_events_actor_id"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["owner_id"],
            ["users.id"],
            name=op.f("fk_governance_events_owner_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_governance_events")),
    )
    op.create_index(
        "ix_events_correlation", "governance_events", ["correlation_id"], unique=False
    )
    op.create_index(
        "ix_events_owner", "governance_events", ["owner_id", "created_at"], unique=False
    )
    op.create_table(
        "policy_revisions",
        sa.Column("action", sa.String(length=48), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column("max_count", sa.Integer(), nullable=False),
        sa.Column("editor_id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "version > 1 AND max_count BETWEEN 1 AND 1000",
            name=op.f("ck_policy_revisions_limits"),
        ),
        sa.ForeignKeyConstraint(
            ["editor_id"],
            ["users.id"],
            name=op.f("fk_policy_revisions_editor_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("action", "version", name=op.f("pk_policy_revisions")),
    )
    op.create_table(
        "governance_requests",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("reviewer_id", sa.Uuid(), nullable=True),
        sa.Column("session_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=48), nullable=False),
        sa.Column("resource_id", sa.Uuid(), nullable=False),
        sa.Column("resource_version", sa.Integer(), nullable=False),
        sa.Column("policy_version", sa.Integer(), nullable=False),
        sa.Column("scope_digest", sa.String(length=64), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "state IN ('PENDING','CONSENTED','APPROVED','REJECTED','CANCELLED','CONSUMED','INVALIDATED','EXPIRED')",
            name=op.f("ck_governance_requests_state"),
        ),
        sa.CheckConstraint(
            "actor_id <> reviewer_id", name=op.f("ck_governance_requests_independent")
        ),
        sa.CheckConstraint(
            "resource_version > 0 AND policy_version > 0",
            name=op.f("ck_governance_requests_versions"),
        ),
        sa.ForeignKeyConstraint(
            ["actor_id"],
            ["users.id"],
            name=op.f("fk_governance_requests_actor_id"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["reviewer_id"],
            ["users.id"],
            name=op.f("fk_governance_requests_reviewer_id"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["session_id"],
            ["login_sessions.id"],
            name=op.f("fk_governance_requests_session_id"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_governance_requests")),
    )
    op.create_index(
        "ix_requests_actor",
        "governance_requests",
        ["actor_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_requests_reviewer",
        "governance_requests",
        ["reviewer_id", "state"],
        unique=False,
    )
    op.create_table(
        "consents",
        sa.Column("request_id", sa.Uuid(), nullable=False),
        sa.Column("mode", sa.String(length=12), nullable=False),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("mode IN ('once','session')", name=op.f("ck_consents_mode")),
        sa.CheckConstraint(
            "state IN ('GRANTED','DENIED','REVOKED','EXPIRED','CONSUMED','INVALIDATED')",
            name=op.f("ck_consents_state"),
        ),
        sa.ForeignKeyConstraint(
            ["request_id"],
            ["governance_requests.id"],
            name=op.f("fk_consents_request_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("request_id", name=op.f("pk_consents")),
    )
    op.execute(
        "GRANT SELECT,INSERT ON governance_requests,consents,policy_revisions,governance_events TO aegis_app"
    )
    op.execute("GRANT UPDATE(state,decided_at) ON governance_requests TO aegis_app")
    op.execute("GRANT UPDATE(state,revoked_at) ON consents TO aegis_app")
    op.execute("""INSERT INTO role_permissions(role,permission)
        SELECT name,p FROM roles CROSS JOIN (VALUES ('governance.own'),('consent.manage')) AS permissions(p)
        UNION ALL VALUES ('administrator','policy.manage'),('operator','requests.review'),('administrator','requests.review')""")


def downgrade() -> None:
    """Downgrade schema."""
    op.execute(
        "DELETE FROM role_permissions WHERE permission IN ('governance.own','consent.manage','policy.manage','requests.review')"
    )
    op.drop_table("consents")
    op.drop_index("ix_requests_reviewer", table_name="governance_requests")
    op.drop_index("ix_requests_actor", table_name="governance_requests")
    op.drop_table("governance_requests")
    op.drop_table("policy_revisions")
    op.drop_index("ix_events_owner", table_name="governance_events")
    op.drop_index("ix_events_correlation", table_name="governance_events")
    op.drop_table("governance_events")
