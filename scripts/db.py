"""Database operator commands. Never print raw driver errors."""

import os
import sys

from aegis.config import LOCAL, Settings
from aegis.core.db.connection import connect, migrations, probe
from alembic import command
from pydantic import SecretStr
from sqlalchemy import text

from scripts.postgres import development


def main(action: str) -> int:
    if action == "db-history":
        command.history(migrations())
        return 0
    settings = Settings()
    if action in ("db-up", "db-down"):
        if not settings.managed:
            raise ValueError("Managed development only")
        if action == "db-down":
            development.stop()
            return 0
        settings.db = development.start()
    db = settings.db
    if not db:
        print("Database unconfigured")
        return 1
    password = None
    if action in ("db-migrate", "create-admin", "sessions-cleanup"):
        secret = os.getenv("AEGIS_MIGRATION_PASSWORD")
        if not secret and settings.managed:
            secret = (LOCAL / "migration").read_text().strip()
        if not secret:
            raise ValueError("Migration password required")
        password = SecretStr(secret)
    engine = connect(db, password)
    try:
        if action in ("create-admin", "sessions-cleanup"):
            from scripts.accounts import bootstrap, cleanup

            (bootstrap if action == "create-admin" else cleanup)(engine)
            print("Completed", action)
            return 0
        if action in ("db-current", "db-migrate"):
            with engine.begin() as conn:
                cfg = migrations()
                cfg.attributes["connection"] = conn
                if action == "db-migrate":
                    conn.execute(text("SELECT pg_advisory_xact_lock(917024)"))
                    command.upgrade(cfg, "head")
                command.current(cfg)
            return 0
        report = probe(engine)
        print(report.model_dump_json())
        return int(
            not report.ready if action == "db-check" else report.database != "connected"
        )
    finally:
        engine.dispose()


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1]))
    except Exception:
        sys.exit(
            "Database command failed. Check Podman, configuration, permissions and migration state."
        )
