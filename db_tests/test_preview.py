"""Only control messages against an isolated cluster. No access to media devices."""

from datetime import timedelta
from uuid import UUID, uuid4

import pytest
from aegis.core import governance as gov
from aegis.core.db.connection import transaction
from aegis.core.db.models import GovernanceRequest, Membership, PolicyRevision
from fastapi.testclient import TestClient

from db_tests.conftest import Target
from db_tests.test_auth import ROOT, browser
from db_tests.test_governance import event_kinds, uid
from db_tests.test_governance import reviewer as reviewer
from db_tests.test_governance import user as user

BASE = ROOT + "rewind/preview/"


def begin(c: TestClient) -> dict[str, str]:
    attempt = str(uuid4())
    r = c.post(BASE + "start", json={"attempt": attempt, "consent": True})
    assert r.status_code == 200, r.text
    assert 0 < r.json()["remaining_ms"] <= 120000
    return {"ticket": r.json()["ticket"], "attempt": attempt}


def test_restrictions(cluster: Target, user: TestClient, reviewer: TestClient) -> None:
    data = {"attempt": str(uuid4()), "consent": True}
    with browser(cluster) as guest:
        assert guest.post(BASE + "start", json=data).status_code == 401
    assert user.post(BASE + "start", json=data).status_code == 403
    assert (
        reviewer.post(BASE + "start", json=data | {"consent": False}).status_code == 403
    )
    assert (
        reviewer.post(BASE + "start", json=data | {"frame": "invalid"}).status_code
        == 422
    )
    assert (
        reviewer.post(
            BASE + "start", json=data, headers={"Origin": "https://example.org"}
        ).status_code
        == 403
    )


def test_scoped_preview(reviewer: TestClient, user: TestClient) -> None:
    d = begin(reviewer)
    assert user.post(BASE + "check", json=d).status_code == 404
    assert (
        reviewer.post(BASE + "check", json=d | {"attempt": str(uuid4())}).status_code
        == 404
    )
    assert reviewer.post(BASE + "check", json=d).status_code == 200
    assert reviewer.post(BASE + "stop", json=d).status_code == 200
    assert reviewer.post(BASE + "check", json=d).status_code == 403
    assert {"consent_granted", "consent_revoked"}.issubset(
        event_kinds(reviewer, d["ticket"])
    )


@pytest.mark.parametrize(
    "change", ["role", "expiry", "rewind.preview", "rewind.camera"]
)
def test_revoked(cluster: Target, reviewer: TestClient, change: str) -> None:
    d = begin(reviewer)
    key = uid(reviewer)
    with transaction(cluster[2]) as db:
        if change == "expiry":
            db.get_one(GovernanceRequest, UUID(d["ticket"])).expires_at = (
                gov.now() - timedelta(seconds=1)
            )
        elif change == "role":
            db.delete(db.get_one(Membership, (key, "operator")))
        else:
            db.add(
                PolicyRevision(
                    action=change, version=2, enabled=False, max_count=1, editor_id=key
                )
            )
    try:
        assert reviewer.post(BASE + "check", json=d).status_code == 403
    finally:
        with transaction(cluster[2]) as db:
            if change == "role":
                db.add(Membership(user_id=key, role="operator"))
            if change.startswith("rewind."):
                db.delete(db.get_one(PolicyRevision, (change, 2)))


@pytest.mark.parametrize(
    "action",
    [
        "rewind.markers",
        "rewind.analyze",
        "rewind.reference",
        "rewind.preview",
        "rewind.camera",
    ],
)
def test_marker_scope(
    cluster: Target, reviewer: TestClient, user: TestClient, action: str
) -> None:
    body = {"attempt": str(uuid4()), "analysis": True, "consent": True}
    assert user.post(BASE + "start", json=body).status_code == 403
    assert (
        reviewer.post(BASE + "start", json=body | {"consent": False}).status_code == 403
    )
    result = reviewer.post(BASE + "start", json=body)
    assert result.status_code == 200
    data = {
        "ticket": result.json()["ticket"],
        "attempt": body["attempt"],
        "analysis": True,
    }
    assert (
        reviewer.post(BASE + "check", json=data | {"analysis": False}).status_code
        == 404
    )
    assert reviewer.post(BASE + "check", json=data).status_code == 200
    key = uid(reviewer)
    with transaction(cluster[2]) as db:
        db.add(
            PolicyRevision(
                action=action, version=2, enabled=False, max_count=1, editor_id=key
            )
        )
    try:
        assert reviewer.post(BASE + "check", json=data).status_code == 403
        assert reviewer.post(BASE + "start", json=body).status_code == 403
    finally:
        with transaction(cluster[2]) as db:
            db.delete(db.get_one(PolicyRevision, (action, 2)))
