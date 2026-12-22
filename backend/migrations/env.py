"""Only run on an explicitly supplied migration connection."""

from aegis.core.db.models import Base
from alembic import context

connection = context.config.attributes.get("connection")
if connection is None:
    raise RuntimeError("Use make db-migrate with dedicated migration credentials")
context.configure(
    connection=connection, target_metadata=Base.metadata, compare_server_default=True
)
with context.begin_transaction():
    context.run_migrations()
