"""Real session, policy, storage and audit checks with a counted synthetic provider."""

from collections.abc import Iterator
from datetime import UTC, datetime
from uuid import UUID

import pytest
from aegis.api.app import log
from aegis.config import Settings
from aegis.core.db.connection import transaction
from aegis.core.db.models import Membership
from aegis.core.inference import Answer, Diagnostics, Failure, Hardware, Prompt, Status
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from db_tests.conftest import Target
from db_tests.test_auth import COOKIE, ROOT, browser, join

AI = ROOT + "ai/"
PROMPT = {"text": "PrivateCanary"}


class Synthetic:
    def __init__(self) -> None:
        self.calls: list[str] = []
        self.offline = False
        self.closed = False

    async def status(self) -> Status:
        self.calls.append("status")
        if self.offline:
            raise Failure("runtime_offline")
        return Status(
            version="1.0.0",
            checked_at=datetime.now(UTC),
            models=[],
            input_limit=512,
            output_limit=96,
            context=2048,
        )

    async def diagnostics(self) -> Diagnostics:
        self.calls.append("diagnostics")
        return Diagnostics(hardware=Hardware(), residency="unloaded")

    async def generate(
        self, uid: UUID, prompt: Prompt, structured: bool = False
    ) -> Answer:
        self.calls.append("json" if structured else "generate")
        if self.offline:
            raise Failure("runtime_offline")
        return Answer(
            request_id=uid,
            output="OutputCanary",
            reason="stop",
            input_tokens=None,
            output_tokens=None,
            load_ms=None,
            generation_ms=None,
            first_token_ms=None,
            elapsed_ms=1,
            tokens_per_second=None,
        )

    async def close(self) -> None:
        self.closed = True


type Fixture = tuple[TestClient, Synthetic]


@pytest.fixture
def target(
    cluster: Target, runtime: Engine, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Fixture]:
    provider = Synthetic()

    def factory(config: Settings) -> Synthetic:
        return provider

    monkeypatch.setattr("aegis.api.app.Ollama", factory)
    with browser(cluster) as c:
        yield c, provider
    assert provider.closed


def promote(c: TestClient, cluster: Target, role: str = "administrator") -> None:
    key = UUID(c.get(ROOT + "auth/me").json()["id"])
    with transaction(cluster[2]) as db:
        db.add(Membership(user_id=key, role=role))


def test_guest_viewer_and_csrf(target: Fixture) -> None:
    c, p = target
    assert c.get(AI + "status").status_code == 401
    assert c.post(AI + "generate", json=PROMPT).status_code == 401
    join(c)
    assert c.get(AI + "diagnostics").status_code == 403
    assert c.post(AI + "generate", json=PROMPT).status_code == 403
    assert (
        c.post(AI + "generate", json={**PROMPT, "model": "qwen2.5:7b"}).status_code
        == 403
    )
    assert c.post(AI + "benchmark", json={"task": "fact"}).status_code == 403
    assert (
        c.post(AI + "generate", json=PROMPT, headers={"x-aegis-csrf": "0"}).status_code
        == 403
    )
    assert not p.calls
    assert c.get(AI + "status").json()["models"] == []
    assert p.calls == ["status"]


def test_operator_privacy(
    target: Fixture, cluster: Target, monkeypatch: pytest.MonkeyPatch
) -> None:
    c, p = target
    logs: list[str] = []
    monkeypatch.setattr(log, "log", lambda level, msg: logs.append(msg))
    data = join(c)
    promote(c, cluster, "operator")
    assert c.get(AI + "diagnostics").status_code == 403
    assert c.post(AI + "benchmark", json={"task": "json"}).status_code == 403
    result = c.post(AI + "generate", json=PROMPT)
    assert result.json()["output"] == "OutputCanary" and p.calls == ["generate"]
    key = result.headers["X-Request-ID"]
    assert result.json()["request_id"] == key
    events = c.get(ROOT + "governance/events?correlation_id=" + key)
    assert {e["kind"] for e in events.json()} == {"evaluated", "inference"}
    for canary in ["PrivateCanary", "OutputCanary", data["email"], c.cookies[COOKIE]]:
        assert canary not in events.text + "".join(logs)


@pytest.mark.parametrize(
    "data",
    [
        {"text": "s" * 513},
        {"text": "s", "max_tokens": 97},
        {"text": "a", "model": "external"},
        {"text": "a", "base_url": "https://example.org"},
    ],
)
def test_limits(target: Fixture, cluster: Target, data: dict[str, object]) -> None:
    c, p = target
    join(c)
    promote(c, cluster)
    assert c.post(AI + "generate", json=data).status_code == 422
    assert not p.calls


def test_admin_policy(target: Fixture, cluster: Target) -> None:
    c, p = target
    data = join(c)
    promote(c, cluster)
    assert c.get(AI + "diagnostics").status_code == 200
    assert c.post(AI + "benchmark", json={"task": "json"}).status_code == 200
    path = ROOT + "governance/policies/core.generate"
    edit = dict(
        expected_version=1, password=data["password"], enabled=False, max_count=1
    )
    assert c.patch(path, json=edit).status_code == 200
    assert c.post(AI + "generate", json=PROMPT).status_code == 403
    assert (
        c.post(AI + "generate", json={**PROMPT, "model": "qwen2.5:7b"}).status_code
        == 403
    )
    assert c.post(AI + "benchmark", json={"task": "fact"}).status_code == 403
    assert c.get(AI + "vision/diagram/0").status_code == 403
    assert p.calls == ["diagnostics", "json"]
    assert (
        c.patch(path, json={**edit, "expected_version": 2, "enabled": True}).status_code
        == 200
    )


def test_runtime_reconnect(target: Fixture, cluster: Target) -> None:
    c, p = target
    join(c)
    promote(c, cluster)
    p.offline = True
    assert c.get(AI + "status").json()["code"] == "runtime_offline"
    assert c.post(AI + "generate", json=PROMPT).status_code == 503
    assert c.get(ROOT + "skills").status_code == 200
    assert c.get(ROOT + "auth/me").status_code == 200
    assert "runtime_offline" in c.get(ROOT + "governance/events").text
    p.offline = False
    assert c.get(AI + "status").status_code == 200


def test_governance_failure(target: Fixture, cluster: Target) -> None:
    c, p = target
    join(c)
    promote(c, cluster)
    with cluster[2].begin() as conn:
        conn.execute(text("REVOKE INSERT ON governance_events FROM aegis_app"))
    try:
        assert c.post(AI + "generate", json=PROMPT).status_code == 503
        assert not p.calls
    finally:
        with cluster[2].begin() as conn:
            conn.execute(text("GRANT INSERT ON governance_events TO aegis_app"))


def test_database_outage(target: Fixture, cluster: Target) -> None:
    c, p = target
    join(c)
    promote(c, cluster)
    instance, db, _ = cluster
    instance.stop()
    try:
        assert c.post(AI + "generate", json=PROMPT).status_code == 503
        assert c.get(ROOT + "health").status_code == 200
        assert not p.calls
    finally:
        assert instance.start().port == db.port
    assert c.get(AI + "status").status_code == 200


def test_operator_missing_permission(target: Fixture, cluster: Target) -> None:
    c, p = target
    join(c)
    promote(c, cluster, "operator")
    with cluster[2].begin() as conn:
        conn.execute(
            text(
                "DELETE FROM role_permissions WHERE role='operator' AND permission='ai.generate'"
            )
        )
    try:
        assert c.post(AI + "generate", json=PROMPT).status_code == 403
        assert (
            c.post(AI + "generate", json={**PROMPT, "model": "qwen2.5:7b"}).status_code
            == 403
        )
        assert not p.calls
    finally:
        with cluster[2].begin() as conn:
            conn.execute(
                text("INSERT INTO role_permissions VALUES ('operator','ai.generate')")
            )


def test_vision_policy_and_no_transport(target: Fixture, cluster: Target) -> None:
    c, provider = target
    catalog = AI + "vision/catalog"
    demo = AI + "vision/diagram/0"
    assert c.get(catalog).status_code == 401
    assert c.get(demo).status_code == 401
    join(c)
    assert len(c.get(catalog).json()) == 3
    assert c.get(demo).status_code == 403
    promote(c, cluster)
    assert c.get(demo).json()["verdict"] == "correct"
    assert c.get(AI + "vision/diagram/21").status_code == 422
    assert (
        c.post(
            AI + "generate", json={"text": "fixture", "images": ["SyntheticCanary"]}
        ).status_code
        == 422
    )
    assert (
        c.post(
            AI + "generate",
            json={"text": "fixture", "model": "qwen3-vl:2b-instruct-q4_K_M"},
        ).status_code
        == 422
    )
    assert not provider.calls


def test_synthetic_vision_scope(target: Fixture, cluster: Target) -> None:
    c, p = target
    url = AI + "vision/evaluate"
    body = dict(
        model="qwen3-vl:2b-instruct-q4_K_M", suite="development", variant="C", index=0
    )
    assert c.post(url, json=body).status_code == 401
    join(c)
    assert c.post(url, json=body).status_code == 403
    assert c.get(AI + "vision/preview/0").status_code == 403
    promote(c, cluster)
    assert c.post(url, json=body, headers={"x-aegis-csrf": "0"}).status_code == 403
    denied = c.post(url, json={**body, "image": "SecretImage"})
    assert denied.status_code == 422 and "SecretImage" not in denied.text
    assert c.get(AI + "vision/preview/0").content.startswith(b"\x89PNG")
    assert c.post(url, json=body).json()["code"] == "vision_unavailable"
    assert not p.calls


def test_photo_scope(target: Fixture, cluster: Target) -> None:
    from time import time

    from scripts.object_benchmark import slots

    c, p = target
    url = AI + "vision/identify"
    photo = AI + "vision/objects/1"
    body = slots()[0].model_dump()
    assert c.post(url, json=body).status_code == 401
    assert c.get(photo).status_code == 401
    join(c)
    assert c.post(url, json=body).status_code == 403
    assert c.get(photo).status_code == 403
    promote(c, cluster)
    assert c.post(url, json=body, headers={"x-aegis-csrf": "0"}).status_code == 403
    assert c.get(photo + "?size=25&x=76").status_code == 422
    assert c.get(photo).headers["cache-control"] == "no-store"
    for key in ("image", "path", "url", "name", "prompt"):
        denied = c.post(url, json=body | {key: "SecretImage"})
        assert denied.status_code == 422 and "SecretImage" not in denied.text
    assert (
        c.post(url, json=body | {"observed_ms": int(time() * 1000)}).json()["code"]
        == "vision_unavailable"
    )
    assert not p.calls
