"""Core authentication and session history

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-22 11:38:48.819374

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "auth_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("kind", sa.String(length=40), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_auth_events_user_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_auth_events")),
    )
    op.create_index(
        "ix_auth_events_user", "auth_events", ["user_id", "created_at"], unique=False
    )
    op.create_table(
        "login_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("digest", sa.String(length=64), nullable=False),
        sa.Column("last_activity", sa.DateTime(timezone=True), nullable=False),
        sa.Column("idle_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reason", sa.String(length=32), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "(revoked_at IS NULL) = (reason IS NULL)",
            name=op.f("ck_login_sessions_revocation"),
        ),
        sa.CheckConstraint(
            "idle_until <= expires_at", name=op.f("ck_login_sessions_lifetime")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_login_sessions_user_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_login_sessions")),
        sa.UniqueConstraint("digest", name=op.f("uq_login_sessions_digest")),
    )
    op.create_index(
        "ix_sessions_expiry", "login_sessions", ["idle_until"], unique=False
    )
    op.create_index(
        "ix_sessions_user", "login_sessions", ["user_id", "revoked_at"], unique=False
    )
    op.create_table(
        "role_permissions",
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("permission", sa.String(length=40), nullable=False),
        sa.ForeignKeyConstraint(
            ["role"],
            ["roles.name"],
            name=op.f("fk_role_permissions_role"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("role", "permission", name=op.f("pk_role_permissions")),
    )
    op.add_column("users", sa.Column("email", sa.String(length=254), nullable=True))
    op.add_column(
        "users", sa.Column("display_name", sa.String(length=80), nullable=True)
    )
    op.add_column(
        "users", sa.Column("password_hash", sa.String(length=256), nullable=True)
    )
    op.add_column(
        "users",
        sa.Column("active", sa.Boolean(), server_default="false", nullable=False),
    )
    op.create_unique_constraint(op.f("uq_users_email"), "users", ["email"])
    op.create_check_constraint(
        op.f("ck_users_canonical"), "users", "email IS NULL OR email=lower(email)"
    )
    op.create_check_constraint(
        op.f("ck_users_credentials"),
        "users",
        "NOT active OR (email IS NOT NULL AND display_name IS NOT NULL AND password_hash IS NOT NULL)",
    )
    op.execute("""INSERT INTO role_permissions(role,permission)
        SELECT name, p FROM roles CROSS JOIN (VALUES ('skills.read'),('skills.write')) AS permissions(p)
        ON CONFLICT DO NOTHING""")
    op.execute(
        "INSERT INTO role_permissions VALUES ('administrator','events.review') ON CONFLICT DO NOTHING"
    )
    op.execute("ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY")
    op.execute(
        "CREATE POLICY membership_read ON user_roles FOR SELECT TO aegis_app USING (true)"
    )
    op.execute(
        "CREATE POLICY registration ON user_roles FOR INSERT TO aegis_app WITH CHECK (role='viewer')"
    )
    op.execute("GRANT INSERT ON user_roles,users TO aegis_app")
    op.execute("GRANT UPDATE (display_name,password_hash) ON users TO aegis_app")
    op.execute("GRANT SELECT ON role_permissions TO aegis_app")
    op.execute("GRANT SELECT, INSERT ON auth_events,login_sessions TO aegis_app")
    op.execute(
        "GRANT UPDATE (idle_until,last_activity,revoked_at,reason) ON login_sessions TO aegis_app"
    )
    op.execute("""CREATE FUNCTION revoke_disabled() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          UPDATE public.login_sessions SET revoked_at=now(), reason='disabled' WHERE user_id=NEW.id AND revoked_at IS NULL;
          RETURN NEW;
        END $$""")
    op.execute(
        "CREATE TRIGGER disabled AFTER UPDATE OF active ON users FOR EACH ROW WHEN (NOT NEW.active) EXECUTE FUNCTION revoke_disabled()"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.execute("DROP TRIGGER disabled ON users")
    op.execute("DROP FUNCTION revoke_disabled()")
    op.execute("REVOKE INSERT ON user_roles,users FROM aegis_app")
    op.execute("DROP POLICY registration ON user_roles")
    op.execute("DROP POLICY membership_read ON user_roles")
    op.execute("ALTER TABLE user_roles DISABLE ROW LEVEL SECURITY")
    op.drop_constraint(op.f("uq_users_email"), "users", type_="unique")
    op.drop_column("users", "active")
    op.drop_column("users", "password_hash")
    op.drop_column("users", "display_name")
    op.drop_column("users", "email")
    op.drop_table("role_permissions")
    op.drop_index("ix_sessions_user", table_name="login_sessions")
    op.drop_index("ix_sessions_expiry", table_name="login_sessions")
    op.drop_table("login_sessions")
    op.drop_index("ix_auth_events_user", table_name="auth_events")
    op.drop_table("auth_events")
