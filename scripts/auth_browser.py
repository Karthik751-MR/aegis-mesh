"""Run the browser suite on a fresh disposable PostgreSQL cluster only."""

import os
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from aegis.config import Database
from aegis.core import auth
from aegis.core.db.connection import connect, migrations, transaction
from alembic import command
from pydantic import SecretStr
from sqlalchemy import inspect, text

from scripts.postgres import Cluster


@contextmanager
def isolated() -> Iterator[tuple[Database, auth.Registration]]:
    with TemporaryDirectory() as directory:
        cluster = Cluster("aegis-test-" + uuid4().hex, Path(directory))
        db = cluster.start()
        try:
            owner = connect(
                db, SecretStr((cluster.directory / "migration").read_text())
            )
            try:
                with owner.begin() as conn:
                    if (
                        db.port == 55432
                        or conn.scalar(text("SELECT current_database()"))
                        != "aegis_test"
                        or inspect(conn).get_table_names()
                    ):
                        raise RuntimeError("Expected isolated database")
                    cfg = migrations()
                    cfg.attributes["connection"] = conn
                    command.upgrade(cfg, "head")
                reviewer = auth.Registration(
                    email=uuid4().hex + "@example.org",
                    display_name="Test reviewer",
                    password=SecretStr(uuid4().hex),
                )
                with transaction(owner) as session:
                    auth.register(session, reviewer, admin=True)
            finally:
                owner.dispose()
            yield db, reviewer
        finally:
            cluster.remove_test()


def main() -> None:
    live = os.environ.get("AEGIS_TEST_LIVE_AI") == "1"
    lab = os.environ.get("AEGIS_TEST_PLAYGROUND") == "1"
    with isolated() as (db, reviewer):
        env = {
            k: v for k, v in os.environ.items() if not k.startswith(("AEGIS_", "PG"))
        }
        env.update(
            AEGIS_ENVIRONMENT="test",
            AEGIS_AI_ENABLED="true" if live else "false",
            AEGIS_TEST_LIVE_AI="1" if live else "0",
            AEGIS_TEST_PLAYGROUND="1" if lab else "0",
            AEGIS_TEST_SCREENSHOTS=os.environ.get("AEGIS_TEST_SCREENSHOTS", "0"),
            AEGIS_TEST_REVIEW_EMAIL=reviewer.email,
            AEGIS_TEST_REVIEW_PASSWORD=reviewer.password.get_secret_value(),
            AEGIS_DB__PORT=str(db.port),
            AEGIS_DB__NAME=db.name,
            AEGIS_DB__PASSWORD=db.password.get_secret_value(),
            AEGIS_UI_ORIGIN="http://127.0.0.1:5174",
        )
        subprocess.run(
            [
                "pnpm",
                "exec",
                "playwright",
                "test",
                "--config",
                "playwright.auth.config.ts",
                *(
                    ["--grep", "playground"]
                    if lab
                    else ["--grep", "model management"]
                    if live
                    else []
                ),
            ],
            cwd="frontend",
            env=env,
            check=True,
        )


if __name__ == "__main__":
    main()
