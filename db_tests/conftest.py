"""Integration tests construct disposable clusters, never accept a target URL."""

from collections.abc import Iterator
from uuid import uuid4

import pytest
from aegis.config import Database
from aegis.core.db.connection import (
    connect,
    migrations,
)
from alembic import command
from pydantic import SecretStr
from sqlalchemy import Engine, inspect, text

from scripts.postgres import Cluster


@pytest.fixture(scope="module")
def cluster(
    tmp_path_factory: pytest.TempPathFactory,
) -> Iterator[tuple[Cluster, Database, Engine]]:
    instance = Cluster("aegis-test-" + uuid4().hex, tmp_path_factory.mktemp("isolated"))
    db = instance.start()
    owner = connect(db, SecretStr((instance.directory / "migration").read_text()))
    try:
        with owner.connect() as conn:
            if (
                db.port == 55432
                or conn.scalar(text("SELECT current_database()")) != "aegis_test"
                or inspect(conn).get_table_names()
            ):
                pytest.fail("Expected a fresh disposable database")
        yield instance, db, owner
    finally:
        owner.dispose()
        instance.remove_test()


type Target = tuple[Cluster, Database, Engine]


def upgrade(owner: Engine) -> None:
    with owner.begin() as conn:
        cfg = migrations()
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")


@pytest.fixture(scope="module")
def runtime(cluster: Target) -> Iterator[Engine]:
    _, db, owner = cluster
    upgrade(owner)
    engine = connect(db)
    try:
        yield engine
    finally:
        engine.dispose()
