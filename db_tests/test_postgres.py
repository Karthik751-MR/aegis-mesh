"""Integration tests construct disposable clusters, never accept a target URL."""

import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from threading import Barrier
from uuid import UUID, uuid4

import pytest
from aegis.api.app import create_app
from aegis.config import Settings
from aegis.core import auth, governance
from aegis.core.db.connection import (
    HEAD,
    Conflict,
    StoreError,
    connect,
    migrations,
    probe,
    transaction,
)
from aegis.core.db.models import Membership, Skill, User
from aegis.core.db.skills import history, latest, owned, save
from alembic import command
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import Engine, inspect, select, text
from sqlalchemy.exc import IntegrityError

from db_tests.conftest import Target, upgrade
from db_tests.test_auth import account
from scripts.postgres import Cluster

SAMPLE = Path("docs/examples/board.aegis").read_bytes()


def document(key: UUID, number: int = 1) -> bytes:
    body = json.loads(SAMPLE)
    body["skillId"] = str(key)
    body["revision"] = number
    if number == 2:
        body["history"].append({"revision": 2, "summary": "New revision"})
        body["name"] = "Second"
    return json.dumps(body).encode()


def identity(owner: Engine) -> UUID:
    with transaction(owner) as s:
        user = User(handle="u" + uuid4().hex)
        s.add(user)
        s.flush()
        s.add(Membership(user_id=user.id, role="viewer"))
        return user.id


def test_schema_history_and_preservation(runtime: Engine, cluster: Target) -> None:
    owner = cluster[2]
    uid = identity(owner)
    upgrade(owner)
    with owner.begin() as conn:
        cfg = migrations()
        cfg.attributes["connection"] = conn
        command.check(cfg)
        assert (
            conn.scalar(text("SELECT version_num FROM alembic_version"))
            == HEAD
            == "0004"
        )
    with transaction(runtime) as s:
        assert s.get(User, uid)
    assert probe(runtime).ready


def test_disposable_downgrade(tmp_path: Path) -> None:
    instance = Cluster("aegis-test-" + uuid4().hex, tmp_path)
    db = instance.start()
    owner = connect(db, SecretStr((tmp_path / "migration").read_text()))
    try:
        with owner.connect() as conn:
            if (
                db.port == 55432
                or conn.scalar(text("SELECT current_database()")) != "aegis_test"
                or inspect(conn).get_table_names()
            ):
                pytest.fail("Refusing to downgrade a preexisting database")
        with TestClient(
            create_app(Settings(environment="test", db=db)), base_url="http://localhost"
        ) as client:
            assert client.get("/api/v1/readiness").json()["schema_status"] == "mismatch"
            with owner.begin() as conn:
                cfg = migrations()
                cfg.attributes["connection"] = conn
                command.upgrade(cfg, "0001")
                uid, key = uuid4(), uuid4()
                conn.execute(
                    text("INSERT INTO users(id,handle) VALUES(:id,'legacy')"),
                    {"id": uid},
                )
            with transaction(owner) as db_session:
                save(db_session, uid, document(key))
                save(db_session, uid, document(key, 2))
            with owner.begin() as conn:
                cfg = migrations()
                cfg.attributes["connection"] = conn
                command.upgrade(cfg, "0002")
            settings = Settings(environment="test", db=db)
            registration = auth.Registration.model_validate(account())
            with transaction(owner) as db_session:
                auth.register(db_session, registration)
            with transaction(owner) as db_session:
                token = auth.login(db_session, registration, settings, "")
            with owner.begin() as conn:
                cfg = migrations()
                cfg.attributes["connection"] = conn
                command.upgrade(cfg, "0003")
            with transaction(owner) as db_session:
                actor = auth.authenticate(db_session, token, settings, False)
                request_id = governance.open_request(
                    db_session, actor, governance.Proposal(action="ghost.observe")
                ).id
            upgrade(owner)
            with transaction(owner) as db_session:
                actor = auth.authenticate(db_session, token, settings, False)
                assert "ai.view" in actor.permissions
                assert (
                    governance.locked(db_session, actor, request_id).state == "PENDING"
                )
                assert (
                    auth.authenticate(db_session, token, settings, False).user.email
                    == registration.email
                )
                assert len(history(db_session, uid, key)) == 2
                assert not db_session.get_one(User, uid).active
            assert client.get("/api/v1/readiness").json()["ready"]
            with owner.begin() as conn:
                cfg = migrations()
                cfg.attributes["connection"] = conn
                command.downgrade(cfg, "base")
                assert inspect(conn).get_table_names() == ["alembic_version"]
            upgrade(owner)
            assert client.get("/api/v1/readiness").json()["ready"]
    finally:
        owner.dispose()
        instance.remove_test()


@pytest.mark.parametrize(
    "statement",
    [
        "INSERT INTO roles VALUES ('viewer')",
        "INSERT INTO roles VALUES ('unknown')",
        "INSERT INTO users(id,handle) VALUES(gen_random_uuid(),NULL)",
        "INSERT INTO user_roles(user_id,role) VALUES(gen_random_uuid(),'viewer')",
        "INSERT INTO users(id,handle) VALUES(gen_random_uuid(),'same'),(gen_random_uuid(),'same')",
    ],
)
def test_constraints(cluster: Target, statement: str) -> None:
    with pytest.raises(IntegrityError), cluster[2].begin() as conn:
        conn.execute(text(statement))


def test_ownership_and_revisions(runtime: Engine, cluster: Target) -> None:
    owner = cluster[2]
    uid, other, key = identity(owner), identity(owner), uuid4()
    with transaction(runtime) as s:
        first = save(s, uid, document(key))
        assert first.created_at.utcoffset() == timedelta(0)
        before = owned(s, uid)[0].updated_at
    with pytest.raises(Conflict), transaction(runtime) as s:
        save(s, other, document(key, 2))
    with transaction(runtime) as s:
        second = save(s, uid, document(key, 2))
        assert second.digest != first.digest
    with transaction(runtime) as s:
        assert [r.name for r in history(s, uid, key)] == [first.name, "Second"]
        assert (
            latest(s, other, key) is None
            and history(s, other, key) == []
            and owned(s, other) == []
        )
        assert owned(s, uid)[0].updated_at > before
    with pytest.raises(Conflict), transaction(owner) as s:
        s.execute(text("DELETE FROM users WHERE id=:id"), {"id": uid})
    with pytest.raises(Conflict), transaction(owner) as s:
        s.execute(text("DELETE FROM skills WHERE id=:id"), {"id": key})
    with pytest.raises(Conflict), transaction(runtime) as s:
        save(s, uid, document(key, 2))


def test_atomic_failure_and_cleanup(runtime: Engine, cluster: Target) -> None:
    uid, key = identity(cluster[2]), uuid4()
    with pytest.raises(Conflict), transaction(runtime) as s:
        save(s, uid, document(key))
        save(s, uid, document(key))
    assert not s.in_transaction()
    with transaction(runtime) as s:
        assert not owned(s, uid)
    with pytest.raises(ValueError), transaction(runtime) as s:
        save(s, uid, document(key))
        save(s, uid, b"{}")
    with transaction(runtime) as s:
        assert s.scalar(select(Skill).where(Skill.id == key)) is None


def test_competing_writers(runtime: Engine, cluster: Target) -> None:
    uid, key = identity(cluster[2]), uuid4()
    with transaction(runtime) as s:
        save(s, uid, document(key))
    barrier = Barrier(2)

    def attempt(_: int) -> bool:
        barrier.wait(timeout=5)
        try:
            with transaction(runtime) as s:
                save(s, uid, document(key, 2))
            return True
        except Conflict:
            return False

    with ThreadPoolExecutor(max_workers=2) as workers:
        assert sorted(workers.map(attempt, range(2))) == [False, True]
    with transaction(runtime) as s:
        assert len(history(s, uid, key)) == 2


@pytest.mark.parametrize(
    "sql",
    [
        "CREATE TABLE forbidden(id int)",
        "DELETE FROM skills",
        "UPDATE skill_revisions SET revision=4",
        "INSERT INTO roles VALUES ('viewer')",
    ],
)
def test_runtime_permissions(runtime: Engine, sql: str) -> None:
    with (
        pytest.raises(StoreError, match="Database operation failed"),
        transaction(runtime) as s,
    ):
        s.execute(text(sql))


def test_restart_and_reconnect(runtime: Engine, cluster: Target) -> None:
    instance, db, owner = cluster
    uid, key = identity(owner), uuid4()
    with transaction(runtime) as s:
        save(s, uid, document(key))
    with TestClient(
        create_app(Settings(environment="test", db=db)), base_url="http://localhost"
    ) as client:
        assert client.get("/api/v1/readiness").json()["ready"]
        instance.stop()
        try:
            assert client.get("/api/v1/health").status_code == 200
            assert client.get("/api/v1/readiness").json() == {
                "ready": False,
                "database": "unavailable",
                "schema_status": "unknown",
            }
        finally:
            assert instance.start().port == db.port
        assert client.get("/api/v1/readiness").json()["ready"]
    with transaction(runtime) as s:
        assert latest(s, uid, key)


def test_revision_metadata_and_immutable_history(
    runtime: Engine, cluster: Target
) -> None:
    owner = cluster[2]
    uid, key = identity(owner), uuid4()
    with transaction(runtime) as s:
        save(s, uid, document(key))
    changed = json.loads(document(key, 2))
    changed["history"][0]["summary"] = "Changed predecessor"
    with pytest.raises(Conflict), transaction(runtime) as s:
        save(s, uid, json.dumps(changed).encode())
    with pytest.raises(Conflict), transaction(owner) as s:
        s.execute(
            text("UPDATE skill_revisions SET name='mismatch' WHERE skill_id=:key"),
            {"key": key},
        )
    with transaction(runtime) as s:
        assert len(history(s, uid, key)) == 1
        s.execute(
            text(
                "UPDATE skills SET status='archived',updated_at=clock_timestamp() WHERE id=:key"
            ),
            {"key": key},
        )
    with pytest.raises(Conflict), transaction(runtime) as s:
        save(s, uid, document(key, 2))


def test_runtime_identity(runtime: Engine) -> None:
    with runtime.connect() as conn:
        assert conn.scalar(text("SELECT current_user")) == "aegis_app"
        assert conn.scalar(text("SHOW timezone")) == "UTC"
        assert not conn.scalar(
            text("SELECT rolsuper FROM pg_roles WHERE rolname=current_user")
        )
