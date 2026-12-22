import getpass
import json
import secrets
import sys
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from aegis.api.app import create_app, log
from aegis.config import Settings
from aegis.core import auth
from aegis.core.db.connection import transaction
from aegis.core.db.models import AuthEvent, LoginSession, User
from argon2 import PasswordHasher
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select, text

from db_tests.conftest import Target
from scripts.accounts import cleanup

ORIGIN = "http://127.0.0.1:5173"
HEADERS = {"origin": ORIGIN, "x-aegis-csrf": "1"}
ROOT = "/api/v1/"
COOKIE = "aegis_session"
SAMPLE = Path("docs/examples/board.aegis").read_bytes()


def browser(target: Target, origin: str = ORIGIN) -> TestClient:
    return TestClient(
        create_app(Settings(environment="test", db=target[1], ui_origin=origin)),
        base_url=origin,
        headers={**HEADERS, "origin": origin},
    )


@pytest.fixture
def client(cluster: Target, runtime: Engine) -> Iterator[TestClient]:
    with browser(cluster) as c:
        yield c


def account() -> dict[str, str]:
    return dict(
        display_name="Synthetic",
        email=uuid4().hex + "@example.org",
        password="長" * 70 + secrets.token_urlsafe(),
    )


def login(c: TestClient, data: dict[str, str]) -> int:
    return int(
        c.post(
            ROOT + "auth/login", json={k: data[k] for k in ("email", "password")}
        ).status_code
    )


def join(c: TestClient) -> dict[str, str]:
    data = account()
    assert c.post(ROOT + "auth/register", json=data).status_code == 202
    assert login(c, data) == 204
    return data


def test_registration(client: TestClient, cluster: Target) -> None:
    data = join(client)
    me = client.get(ROOT + "auth/me").json()
    assert me["roles"] == ["viewer"] and not me["email_verified"]
    assert me["permissions"] == [
        "ai.view",
        "consent.manage",
        "governance.own",
        "skills.read",
        "skills.write",
    ]
    assert (
        client.post(
            ROOT + "auth/register", json={**data, "email": data["email"].upper()}
        ).status_code
        == 202
    )
    assert (
        client.patch(ROOT + "users/me", json={"display_name": "Updated"}).json()[
            "display_name"
        ]
        == "Updated"
    )
    assert (
        client.patch(
            ROOT + "users/me",
            json={"display_name": "Updated", "roles": ["administrator"]},
        ).status_code
        == 422
    )
    with transaction(cluster[2]) as s:
        user = s.scalars(select(User).where(User.email == data["email"])).one()
        assert user.password_hash and user.password_hash.startswith("$argon2id$")
        assert data["password"] not in user.password_hash
        user.password_hash = PasswordHasher(time_cost=2).hash(data["password"])
    assert login(client, data) == 204
    with transaction(cluster[2]) as s:
        stored = s.scalar(select(User.password_hash).where(User.email == data["email"]))
        assert stored and not auth.HASHER.check_needs_rehash(stored)


@pytest.mark.parametrize(
    "change",
    [
        {"email": "invalid"},
        {"password": "x" * 14},
        {"password": "x" * 257},
        {"display_name": " "},
        {"role": "administrator"},
        {"owner_id": "other"},
    ],
)
def test_validation(client: TestClient, change: dict[str, str]) -> None:
    data = account()
    response = client.post(ROOT + "auth/register", json={**data, **change})
    assert response.status_code == 422 and data["password"] not in response.text


def test_race(client: TestClient, cluster: Target) -> None:
    data = account()
    with ThreadPoolExecutor(2) as pool:
        codes = list(
            pool.map(
                lambda _: client.post(ROOT + "auth/register", json=data).status_code,
                range(2),
            )
        )
    assert codes == [202, 202]
    with transaction(cluster[2]) as db:
        user = db.scalars(select(User).where(User.email == data["email"])).one()
        assert db.scalars(
            select(AuthEvent.kind).where(AuthEvent.user_id == user.id)
        ).all() == ["registration"]
    assert login(client, data) == 204


def test_disabled(client: TestClient, cluster: Target) -> None:
    data = join(client)
    assert (
        login(client, account())
        == login(client, {**data, "password": secrets.token_hex(24)})
        == 401
    )
    with cluster[2].begin() as conn:
        conn.execute(
            text("UPDATE users SET active=false WHERE email=:email"),
            {"email": data["email"]},
        )
    assert login(client, data) == 401
    assert client.get(ROOT + "skills").status_code == 401


def test_sessions(client: TestClient, cluster: Target) -> None:
    data = join(client)
    first = client.cookies[COOKIE]
    assert login(client, data) == 204
    assert first != client.cookies[COOKIE]
    with browser(cluster) as other:
        other.cookies.set(COOKIE, first)
        assert other.get(ROOT + "skills").status_code == 401
        other.cookies.clear()
        assert login(other, data) == 204
        devices = client.get(ROOT + "auth/sessions").json()
        key = next(row["id"] for row in devices if not row["current"])
        assert client.delete(ROOT + "auth/sessions/" + key).status_code == 204
        assert other.get(ROOT + "skills").status_code == 401
        assert login(other, data) == 204
        assert client.post(ROOT + "auth/logout-all", json={}).status_code == 204
        assert other.get(ROOT + "skills").status_code == 401
        assert client.get(ROOT + "skills").status_code == 401


def test_persistence(client: TestClient, cluster: Target) -> None:
    join(client)
    token = client.cookies[COOKIE]
    with browser(cluster) as restarted:
        restarted.cookies.set(COOKIE, token)
        assert restarted.get(ROOT + "skills").status_code == 200
    assert client.post(ROOT + "auth/logout", json={}).status_code == 204
    with browser(cluster) as restarted:
        restarted.cookies.set(COOKIE, token)
        assert restarted.get(ROOT + "skills").status_code == 401


@pytest.mark.parametrize("absolute", [False, True])
def test_expiry(client: TestClient, cluster: Target, absolute: bool) -> None:
    join(client)
    key = auth.digest(client.cookies[COOKIE])
    with cluster[2].begin() as conn:
        stmt = "UPDATE login_sessions SET idle_until=now()-interval '2 seconds'"
        if absolute:
            stmt += ",expires_at=now()-interval '1 second'"
        conn.execute(text(stmt + " WHERE digest=:key"), {"key": key})
    assert client.get(ROOT + "skills").status_code == 401
    cleanup(cluster[2])
    with transaction(cluster[2]) as s:
        assert not s.scalar(select(LoginSession).where(LoginSession.digest == key))


def test_password(client: TestClient, cluster: Target) -> None:
    data = join(client)
    new = secrets.token_urlsafe()
    with browser(cluster) as other:
        assert login(other, data) == 204
        for old, status in [(new, 403), (data["password"], 204)]:
            assert (
                client.post(
                    ROOT + "users/me/change-password",
                    json=dict(current_password=old, password=new),
                ).status_code
                == status
            )
        assert other.get(ROOT + "skills").status_code == 401
    assert login(client, data) == 401
    assert login(client, {**data, "password": new}) == 204


def test_isolation(client: TestClient, cluster: Target) -> None:
    assert client.get(ROOT + "skills").status_code == 401
    data = join(client)
    assert client.get(ROOT + "admin/events").status_code == 403
    assert client.post(ROOT + "skills", json={}).status_code == 422
    doc = client.post(ROOT + "skills", json=json.loads(SAMPLE)).json()["body"]
    path = ROOT + "skills/" + doc["skillId"]
    assert client.get(path).json()["body"] == doc
    doc["revision"] = 2
    doc["history"].append(dict(revision=2, summary="Updated"))
    assert client.post(path + "/revisions", json=doc).status_code == 201
    assert len(client.get(path + "/revisions").json()) == 2
    with browser(cluster) as other:
        join(other)
        assert other.get(ROOT + "skills").json() == []
        assert (
            other.get(path).status_code
            == other.get(path + "/revisions").status_code
            == 404
        )
        assert other.post(path + "/revisions", json=doc).status_code == 404
    admin = account()
    with transaction(cluster[2]) as s:
        auth.register(s, auth.Registration.model_validate(admin), admin=True)
    with browser(cluster) as other:
        assert login(other, admin) == 204
        assert other.get(ROOT + "admin/events").status_code == 200
        assert other.get(path).status_code == 404
    with cluster[2].begin() as conn:
        conn.execute(
            text(
                "UPDATE user_roles SET role='operator' WHERE user_id=(SELECT id FROM users WHERE email=:email)"
            ),
            {"email": data["email"]},
        )
    assert client.get(path).status_code == 200
    assert client.get(ROOT + "admin/events").status_code == 403
    with cluster[2].begin() as conn:
        conn.execute(
            text(
                "DELETE FROM user_roles WHERE user_id=(SELECT id FROM users WHERE email=:email)"
            ),
            {"email": data["email"]},
        )
    assert client.get(path).status_code == 403


def test_throttle(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    data = account()
    monkeypatch.setattr(auth, "monotonic", lambda: 1)
    for n in range(10):
        client.headers["x-forwarded-for"] = str(n)
        assert login(client, data) == 401
    assert login(client, data) == 429
    monkeypatch.setattr(auth, "monotonic", lambda: 62)
    assert login(client, data) == 401


def test_redaction(
    client: TestClient, cluster: Target, monkeypatch: pytest.MonkeyPatch
) -> None:
    logs: list[str] = []
    monkeypatch.setattr(log, "log", lambda level, message: logs.append(message))
    data = join(client)
    token = client.cookies[COOKIE]
    with transaction(cluster[2]) as db:
        assert db.scalar(
            select(LoginSession).where(LoginSession.digest == auth.digest(token))
        )
        recorded = str(list(db.scalars(select(AuthEvent.kind))))
    output = (
        str(logs)
        + recorded
        + "".join(
            client.get(ROOT + path).text
            for path in ["auth/me", "auth/events", "auth/sessions"]
        )
    )
    assert (
        token not in output
        and data["password"] not in output
        and "argon2id" not in output
    )


def test_secure_cookie(runtime: Engine, cluster: Target) -> None:
    with browser(cluster, "https://localhost") as c:
        data = account()
        c.post(ROOT + "auth/register", json=data)
        data.pop("display_name")
        cookie = c.post(ROOT + "auth/login", json=data).headers["set-cookie"].lower()
        assert all(
            flag in cookie
            for flag in [
                "secure",
                "httponly",
                "samesite=strict",
                "path=/api/v1",
                "max-age=",
            ]
        )
        assert "domain=" not in cookie


def test_idle_touch_and_invalid_cookie(client: TestClient, cluster: Target) -> None:
    client.cookies.set(COOKIE, "invalid")
    assert client.get(ROOT + "skills").status_code == 401
    client.cookies.clear()
    join(client)
    key = auth.digest(client.cookies[COOKIE])
    with cluster[2].begin() as conn:
        original = conn.scalar(
            text(
                "UPDATE login_sessions SET last_activity=now()-interval '2 minutes' WHERE digest=:key RETURNING last_activity"
            ),
            {"key": key},
        )

    def activity() -> object:
        with cluster[2].connect() as conn:
            return conn.scalar(
                text("SELECT last_activity FROM login_sessions WHERE digest=:key"),
                {"key": key},
            )

    assert client.get(ROOT + "auth/me").status_code == 200 and activity() == original
    assert client.get(ROOT + "skills").status_code == 200
    touched = activity()
    assert touched != original
    assert client.get(ROOT + "skills").status_code == 200 and touched == activity()


def test_disabled_reactivation_does_not_restore_cookie(
    client: TestClient, cluster: Target
) -> None:
    data = join(client)
    with cluster[2].begin() as conn:
        for enabled in (False, True):
            conn.execute(
                text("UPDATE users SET active=:active WHERE email=:email"),
                {"email": data["email"], "active": enabled},
            )
    assert client.get(ROOT + "skills").status_code == 401
    assert login(client, data) == 204


def test_admin_command_and_role_guard(
    client: TestClient,
    cluster: Target,
    runtime: Engine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from aegis.core.db.connection import StoreError

    from scripts import accounts

    admin = account()
    prompts = iter((admin["email"], admin["display_name"]))
    monkeypatch.setattr(sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr("builtins.input", lambda _: next(prompts))
    monkeypatch.setattr(getpass, "getpass", lambda _: admin["password"])
    accounts.bootstrap(cluster[2])
    assert login(client, admin) == 204
    assert client.get(ROOT + "auth/me").json()["roles"] == ["administrator"]
    assert "admin_bootstrap" in client.get(ROOT + "admin/events").text
    with pytest.raises(StoreError), transaction(runtime) as db:
        db.execute(
            text(
                "INSERT INTO user_roles SELECT id,'operator',now() FROM users WHERE email=:email"
            ),
            {"email": admin["email"]},
        )


def test_account_outage_restores_session(client: TestClient, cluster: Target) -> None:
    data = join(client)
    instance, db, _ = cluster
    instance.stop()
    try:
        assert client.get(ROOT + "auth/me").status_code == 503
        assert (
            client.post(
                ROOT + "governance/requests", json={"action": "rewind.camera"}
            ).status_code
            == 503
        )
        assert COOKIE in client.cookies
    finally:
        assert instance.start().port == db.port
    assert client.get(ROOT + "auth/me").json()["email"] == data["email"]


def test_session_ownership(client: TestClient, cluster: Target) -> None:
    join(client)
    key = client.get(ROOT + "auth/sessions").json()[0]["id"]
    with browser(cluster) as other:
        join(other)
        assert other.delete(ROOT + "auth/sessions/" + key).status_code == 404
    assert client.get(ROOT + "skills").status_code == 200
