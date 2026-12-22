"""Core identity and skill revisions

Revision ID: 0001
Revises:
Create Date: 2026-12-22 11:18:30.724585

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "roles",
        sa.Column("name", sa.String(length=32), nullable=False),
        sa.CheckConstraint(
            "name IN ('viewer','operator','administrator')", name=op.f("ck_roles_known")
        ),
        sa.PrimaryKeyConstraint("name", name=op.f("pk_roles")),
    )
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("handle", sa.String(length=48), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "handle ~ '^[a-z][a-z0-9_]{0,47}$'", name=op.f("ck_users_handle")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("handle", name=op.f("uq_users_handle")),
    )
    op.create_table(
        "skills",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=False),
        sa.Column(
            "status", sa.String(length=16), server_default="draft", nullable=False
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('draft','archived')", name=op.f("ck_skills_status")
        ),
        sa.ForeignKeyConstraint(
            ["owner_id"],
            ["users.id"],
            name=op.f("fk_skills_owner_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_skills")),
    )
    op.create_index(
        "ix_skills_owner_updated", "skills", ["owner_id", "updated_at"], unique=False
    )
    op.create_table(
        "user_roles",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["role"],
            ["roles.name"],
            name=op.f("fk_user_roles_role"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_user_roles_user_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("user_id", "role", name=op.f("pk_user_roles")),
    )
    op.create_index("ix_membership_role", "user_roles", ["role"], unique=False)
    op.create_table(
        "skill_revisions",
        sa.Column("skill_id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("description", sa.String(length=180), nullable=False),
        sa.Column("environment", sa.String(length=32), nullable=False),
        sa.Column("schema_version", sa.String(length=16), nullable=False),
        sa.Column("digest", sa.String(length=64), nullable=False),
        sa.Column("body", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "digest ~ '^[0-9a-f]{64}$'", name=op.f("ck_skill_revisions_digest")
        ),
        sa.CheckConstraint(
            "environment IN ('ghost_demo','rewind_board','echo_workspace')",
            name=op.f("ck_skill_revisions_environment"),
        ),
        sa.CheckConstraint(
            "jsonb_typeof(body) = 'object' AND body @> jsonb_build_object(\n          'skillId',skill_id::text,'revision',revision,'name',name,'description',description,\n          'environment',environment,'schemaVersion',schema_version)\n          AND body ? 'verification' AND jsonb_typeof(body->'verification')='array'\n          AND jsonb_array_length(body->'verification') > 0",
            name=op.f("ck_skill_revisions_metadata"),
        ),
        sa.CheckConstraint(
            "schema_version = '1.0'", name=op.f("ck_skill_revisions_version")
        ),
        sa.CheckConstraint("revision > 0", name=op.f("ck_skill_revisions_positive")),
        sa.ForeignKeyConstraint(
            ["skill_id"],
            ["skills.id"],
            name=op.f("fk_skill_revisions_skill_id"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint(
            "skill_id", "revision", name=op.f("pk_skill_revisions")
        ),
    )
    op.execute(
        "INSERT INTO roles(name) VALUES ('viewer'), ('operator'), ('administrator')"
    )
    op.execute(
        "GRANT SELECT ON users,roles,user_roles,skills,skill_revisions,alembic_version TO aegis_app"
    )
    op.execute("GRANT INSERT ON skills,skill_revisions TO aegis_app")
    op.execute("GRANT UPDATE (updated_at,status) ON skills TO aegis_app")


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("skill_revisions")
    op.drop_index("ix_membership_role", table_name="user_roles")
    op.drop_table("user_roles")
    op.drop_index("ix_skills_owner_updated", table_name="skills")
    op.drop_table("skills")
    op.drop_table("users")
    op.drop_table("roles")
