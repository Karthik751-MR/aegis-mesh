"""Use real sessions, permissions and PostgreSQL locks throughout."""

from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import UUID, uuid4

import pytest
from aegis.config import Settings
from aegis.core import auth
from aegis.core import governance as gov
from aegis.core.db.connection import transaction
from aegis.core.db.models import GovernanceEvent, GovernanceRequest, Membership
from aegis.core.policy import BROWSER, CAMERA, DRAFT
from fastapi.testclient import TestClient
from sqlalchemy import Engine, select, text
from sqlalchemy.exc import ProgrammingError

from db_tests.conftest import Target
from db_tests.test_auth import COOKIE, ROOT, SAMPLE, browser, join, login
from db_tests.test_postgres import document

G = ROOT + "governance/"
R = G + "requests/"
C = G + "consents"
P = G + "policies/"
E = G + "events"


def uid(c: TestClient) -> UUID:
    return UUID(c.get(ROOT + "auth/me").json()["id"])


@pytest.fixture
def user(cluster: Target, runtime: Engine) -> Iterator[TestClient]:
    with browser(cluster) as c:
        join(c)
        yield c


@pytest.fixture
def reviewer(cluster: Target, runtime: Engine) -> Iterator[TestClient]:
    with browser(cluster) as c:
        join(c)
        key = uid(c)
        with transaction(cluster[2]) as db:
            db.add(Membership(user_id=key, role="operator"))
        try:
            yield c
        finally:
            with transaction(cluster[2]) as db:
                db.delete(db.get_one(Membership, (key, "operator")))


def submit(user: TestClient, action: str = CAMERA) -> str:
    data = {"action": action}
    if action == DRAFT:
        data["skill_id"] = user.post(
            ROOT + "skills",
            content=SAMPLE,
            headers={"content-type": "application/json"},
        ).json()["skill_id"]
    response = user.post(G + "requests", json=data)
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def grant(user: TestClient, key: str, mode: str = "once") -> None:
    response = user.post(C, json=dict(request_id=key, decision="grant", mode=mode))
    assert response.status_code == 200 and response.json()["consent"] == "GRANTED", (
        response.text
    )


def event_kinds(user: TestClient, key: str) -> list[str]:
    response = user.get(E, params={"correlation_id": key})
    assert response.status_code == 200, response.text
    return [row["kind"] for row in response.json()]


def actor_token(user: TestClient) -> str:
    return str(user.cookies[COOKIE])


def consume(engine: Engine, token: str, key: str, proposal: gov.Proposal) -> bool:
    with transaction(engine) as db:
        actor = auth.authenticate(db, token, Settings(environment="test"), False)
        return gov.consume(db, actor, UUID(key), proposal)


def test_consent_deny(user: TestClient) -> None:
    key = submit(user)
    assert (
        user.post(
            C, json=dict(request_id=key, decision="grant", mode="session")
        ).status_code
        == 422
    )
    assert (
        user.post(C, json=dict(request_id=key, decision="deny")).json()["state"]
        == "INVALIDATED"
    )
    assert user.post(C, json=dict(request_id=key, decision="grant")).status_code == 409
    assert user.get(C).json()[0]["consent"] == "DENIED"
    assert "consent_denied" in event_kinds(user, key)


def test_consent_observation_double(
    user: TestClient, runtime: Engine, cluster: Target
) -> None:
    data = join(user)
    key = submit(user, BROWSER)

    def tick(c: TestClient, action: str = BROWSER) -> bool:
        with transaction(runtime) as db:
            actor = auth.authenticate(
                db, actor_token(c), Settings(environment="test"), False
            )
            return gov.observation_consent(
                db, actor, UUID(key), gov.Proposal.model_validate({"action": action})
            )

    assert not tick(user)
    grant(user, key, "session")
    assert tick(user) and tick(user) and not tick(user, CAMERA)
    with browser(cluster) as other:
        assert login(other, data) == 204
        assert not tick(other)
        assert (
            other.post(C + "/" + key + "/revoke", json={}).json()["consent"]
            == "REVOKED"
        )
    assert not tick(user)
    assert "consent_revoked" in event_kinds(user, key)
    assert user.post(C, json=dict(request_id=key, decision="grant")).status_code == 409


def test_consent_isolation(user: TestClient, reviewer: TestClient) -> None:
    key = submit(user)
    assert (
        reviewer.post(C, json=dict(request_id=key, decision="grant")).status_code == 404
    )
    grant(user, key)
    assert reviewer.post(C + "/" + key + "/revoke", json={}).status_code == 404
    assert reviewer.get(C).json() == []
    assert event_kinds(reviewer, key) == []
    assert reviewer.get(E + "?system=true").status_code == 403
    assert user.get(G + "requests?view=inbox").status_code == 403
    assert user.get(R + key).json()["verdict"]["reason"] == "UNAVAILABLE"


@pytest.mark.parametrize("action", [CAMERA, DRAFT])
def test_expired_consent_and_request(
    user: TestClient, reviewer: TestClient, action: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    key = submit(user, action)
    grant(user, key)
    later = gov.now() + timedelta(minutes=11)
    monkeypatch.setattr(gov, "now", lambda: later)
    if action == DRAFT:
        assert reviewer.post(R + key + "/approve", json={}).status_code == 409
    result = user.get(R + key).json()
    assert result["state"] == result["consent"] == "EXPIRED"
    assert event_kinds(user, key).count("request_expired") == 1


@pytest.mark.parametrize(
    "operation,state", [("reject", "REJECTED"), ("cancel", "CANCELLED")]
)
def test_closed(
    user: TestClient, reviewer: TestClient, operation: str, state: str
) -> None:
    key = submit(user, DRAFT)
    assert user.post(R + key + "/approve", json={}).status_code == 403
    assert reviewer.post(R + key + "/cancel", json={}).status_code == 403
    assert (
        reviewer.post(C, json=dict(request_id=key, decision="grant")).status_code == 403
    )
    assert (
        reviewer.post(R + key + "/approve", json={"action": "changed"}).status_code
        == 422
    )
    client = user if operation == "cancel" else reviewer
    assert client.post(R + key + "/" + operation, json={}).json()["state"] == state
    assert reviewer.post(R + key + "/approve", json={}).status_code == 409
    assert "request_" + state.lower() in event_kinds(user, key)


def test_concurrent_approval_and_consent_consumption(
    user: TestClient, reviewer: TestClient, runtime: Engine
) -> None:
    key = submit(user, DRAFT)
    data = user.get(R + key).json()
    proposal = gov.Proposal(
        action="core.review_draft", skill_id=UUID(data["resource_id"])
    )
    token = actor_token(user)
    barrier = Barrier(2)

    def approve(i: int) -> int:
        barrier.wait(timeout=5)
        return int(reviewer.post(R + key + "/approve", json={}).status_code)

    def use(i: int) -> bool:
        barrier.wait(timeout=5)
        return consume(runtime, token, key, proposal)

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(approve, range(2))) == [200, 409]
        assert not consume(runtime, token, key, proposal)
        grant(user, key)
        assert sorted(pool.map(use, range(2))) == [False, True]
    assert not consume(runtime, token, key, proposal)
    assert user.get(R + key).json()["consent"] == "CONSUMED"
    events = event_kinds(user, key)
    assert events.count("request_approved") == events.count("request_consumed") == 1


@pytest.mark.parametrize(
    "change",
    [
        "resource",
        "action",
        "parameter",
        "revoked_consent",
        "reviewer",
        "actor",
        "session",
        "policy",
    ],
)
def test_stale(
    user: TestClient,
    reviewer: TestClient,
    runtime: Engine,
    cluster: Target,
    change: str,
) -> None:
    key = submit(user, DRAFT)
    grant(user, key)
    result = reviewer.post(R + key + "/approve", json={}).json()
    assert result["state"] == "APPROVED"
    sid = UUID(result["resource_id"])
    proposal = gov.Proposal(action="core.review_draft", skill_id=sid)
    if change == "resource":
        assert (
            user.post(
                ROOT + f"skills/{sid}/revisions",
                content=document(sid, 2),
                headers={"content-type": "application/json"},
            ).status_code
            == 201
        )
    elif change == "action":
        proposal = gov.Proposal(action="rewind.camera")
    elif change == "parameter":
        proposal = gov.Proposal(action="core.review_draft", skill_id=uuid4())
    elif change == "revoked_consent":
        assert user.post(C + "/" + key + "/revoke", json={}).status_code == 200
    elif change in ("actor", "reviewer"):
        with transaction(cluster[2]) as db:
            db.execute(
                text("UPDATE users SET active=false WHERE id=:id"),
                dict(id=uid(user if change == "actor" else reviewer)),
            )
        if change == "actor":
            assert reviewer.get(R + key).json()["state"] == "INVALIDATED"
            return
    elif change == "session":
        assert user.post(ROOT + "auth/logout", json={}).status_code == 204
        assert reviewer.get(R + key).json()["state"] == "INVALIDATED"
        return
    elif change == "policy":
        with transaction(cluster[2]) as db:
            db.execute(
                text(
                    "INSERT INTO policy_revisions(action,version,enabled,max_count,editor_id) VALUES ('core.review_draft',2,true,5,:id)"
                ),
                dict(id=uid(reviewer)),
            )
    assert not consume(runtime, actor_token(user), key, proposal)
    assert user.get(R + key).json()["state"] == "INVALIDATED"
    assert event_kinds(user, key).count("request_invalidated") == 1


def test_overrides(user: TestClient, cluster: Target) -> None:
    data = join(user)
    edit = dict(
        password=data["password"], enabled=False, max_count=1, expected_version=1
    )
    path = P + "core.read"
    assert user.patch(path, json=edit).status_code == 403
    with transaction(cluster[2]) as db:
        db.add(Membership(user_id=uid(user), role="administrator"))
    assert user.patch(path, json={**edit, "password": "canary"}).status_code == 403
    assert user.patch(P + "echo.delete", json=edit).status_code == 403
    assert (
        user.post(G + "policies", json={**edit, "action": "core.read"}).status_code
        == 201
    )
    assert user.patch(path, json=edit).status_code == 409
    assert user.get(ROOT + "skills").status_code == 403
    assert (
        user.patch(
            path, json={**edit, "expected_version": 2, "enabled": True}
        ).status_code
        == 200
    )
    assert user.get(ROOT + "skills").status_code == 200
    assert [r["version"] for r in user.get(path).json()] == [3, 2, 1]
    assert user.get(path + "?limit=1&offset=2").json()[0]["version"] == 1
    events = user.get(E + "?system=true")
    assert (
        "policy_revised" in events.text
        and "canary" not in events.text
        and data["email"] not in events.text
    )
    assert len(user.get(E + "?limit=1").json()) == 1
    with transaction(cluster[2]) as db:
        db.delete(db.get_one(Membership, (uid(user), "administrator")))


def test_simulator_isolation(user: TestClient, runtime: Engine) -> None:
    def snapshot() -> list[int]:
        with runtime.connect() as conn:
            return [
                conn.scalar(text("SELECT count(*) FROM " + table))
                for table in [
                    "consents",
                    "governance_events",
                    "policy_revisions",
                    "governance_requests",
                    "login_sessions",
                ]
            ]

    before = snapshot()
    for action in [
        CAMERA,
        BROWSER,
        "core.read",
        "echo.delete",
        "echo.rename",
        "missing.action",
    ]:
        result = user.post(G + "simulate", json={"action": action}).json()
        assert result["synthetic"] and not result["executed"]
    assert (
        user.post(G + "simulate", json=dict(action=CAMERA, approved=True)).status_code
        == 422
    )
    assert (
        user.post(
            G + "simulate",
            json=dict(action=CAMERA),
            headers={"origin": "https://example.org"},
        ).status_code
        == 403
    )
    assert before == snapshot()


@pytest.mark.parametrize(
    "sql",
    [
        "DELETE FROM governance_events",
        "UPDATE governance_events SET reason='changed'",
        "UPDATE governance_requests SET action='changed'",
        "DELETE FROM policy_revisions",
    ],
)
def test_append_only(sql: str, runtime: Engine) -> None:
    with pytest.raises(ProgrammingError), runtime.begin() as conn:
        conn.execute(text(sql))


def test_atomic(user: TestClient, runtime: Engine) -> None:
    with pytest.raises(RuntimeError), transaction(runtime) as db:
        actor = auth.authenticate(
            db, actor_token(user), Settings(environment="test"), False
        )
        key = gov.open_request(db, actor, gov.Proposal(action="rewind.camera")).id
        db.flush()
        raise RuntimeError()
    with transaction(runtime) as db:
        assert db.get(GovernanceRequest, key) is None
        assert (
            db.scalar(
                select(GovernanceEvent).where(GovernanceEvent.correlation_id == key)
            )
            is None
        )


def test_approval_rollback(
    user: TestClient, reviewer: TestClient, runtime: Engine
) -> None:
    key = submit(user, DRAFT)
    with pytest.raises(RuntimeError), transaction(runtime) as db:
        actor = auth.authenticate(
            db, actor_token(reviewer), Settings(environment="test"), False
        )
        assert gov.decide(db, actor, UUID(key), "approve").state == gov.State.APPROVED
        db.flush()
        raise RuntimeError("abort before commit")
    assert user.get(R + key).json()["state"] == "PENDING"
    assert "request_approved" not in event_kinds(user, key)


def test_consent_scope_and_redaction(user: TestClient, reviewer: TestClient) -> None:
    canary = "SyntheticCanary"
    import json

    saved = user.post(ROOT + "skills", json={**json.loads(SAMPLE), "name": canary})
    skill = saved.json()["skill_id"]
    assert (
        reviewer.post(
            G + "requests", json={"action": DRAFT, "skill_id": skill}
        ).status_code
        == 404
    )
    assert (
        user.post(
            G + "requests", json={"action": CAMERA, "skill_id": skill}
        ).status_code
        == 422
    )
    response = user.post(G + "requests", json={"action": DRAFT, "skill_id": skill})
    assert response.status_code == 201
    assert canary not in reviewer.get(G + "requests?view=inbox").text
    assert canary not in user.get(E).text
    assert "scope_digest" not in response.text


def test_history_visibility(user: TestClient, cluster: Target) -> None:
    key = submit(user)
    with browser(cluster) as stranger:
        join(stranger)
        assert stranger.get(R + key).status_code == 404
        assert stranger.post(R + key + "/approve", json={}).status_code == 404
        assert event_kinds(stranger, key) == []
        assert "denied" in stranger.get(E).text
    rows = user.get(E, params={"limit": 1}).json()
    second = user.get(E, params={"limit": 1, "offset": 1}).json()
    assert len(rows) == len(second) == 1 and rows[0]["id"] != second[0]["id"]
