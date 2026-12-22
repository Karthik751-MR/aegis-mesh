"""Seed least-privilege Core inference permissions without storing content."""

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""INSERT INTO role_permissions(role,permission) VALUES
        ('viewer','ai.view'),('operator','ai.view'),('administrator','ai.view'),
        ('operator','ai.generate'),('administrator','ai.generate'),
        ('administrator','ai.diagnostics'),('administrator','ai.benchmark')""")


def downgrade() -> None:
    op.execute("""DELETE FROM role_permissions WHERE permission IN
        ('ai.view','ai.generate','ai.diagnostics','ai.benchmark')""")
