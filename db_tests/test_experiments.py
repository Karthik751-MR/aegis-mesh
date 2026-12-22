"""Disposable database and synthetic runtime only."""

from pathlib import Path
from uuid import UUID

import pytest
from aegis.api import experiments
from aegis.config import Settings
from aegis.core.inference import DIGEST, MODEL, Answer, Failure, Model, Prompt, Status
from sqlalchemy import Engine

from db_tests.conftest import Target
from db_tests.test_ai_api import AI, Synthetic, promote
from db_tests.test_auth import ROOT, browser, join

URL = AI + "runs"


class Stub(Synthetic):
    missing = False
    timeout = False

    async def status(self) -> Status:
        status = await super().status()
        if self.missing:
            return status
        return status.model_copy(
            update={
                "models": [Model(name=MODEL, digest=DIGEST, size_bytes=1, loaded=True)]
            }
        )

    async def generate(
        self, uid: UUID, prompt: Prompt, structured: bool = False
    ) -> Answer:
        assert "PrivateCanary" not in prompt.text
        if self.timeout:
            raise Failure("provider_timeout", 504)
        return await super().generate(uid, prompt, structured)


@pytest.fixture
def provider(tmp_path: Path, monkeypatch: pytest.MonkeyPatch, runtime: Engine) -> Stub:
    p = Stub()

    def factory(config: Settings) -> Stub:
        return p

    monkeypatch.setattr(experiments, "PRIVATE", tmp_path)
    monkeypatch.setattr("aegis.api.app.Ollama", factory)
    return p


def test_restrictions(cluster: Target, provider: Stub, tmp_path: Path) -> None:
    with browser(cluster) as c:
        assert c.get(URL).status_code == 401
        data = join(c)
        assert c.post(URL, json={}).status_code == 403
        assert c.get(URL).status_code == 403
        promote(c, cluster)
        assert c.post(URL, json={"profile": "E1", "limit": 512}).status_code == 403
        assert c.post(URL, json={"split": "validation"}).status_code == 403
        for fields in [
            {"split": "final"},
            {"text": "PrivateCanary"},
            {"model": "external"},
            {"limit": 97},
            {"dataset": "custom"},
            {"seed": -1},
        ]:
            assert c.post(URL, json=fields).status_code == 422
        assert not list(tmp_path.rglob("*.json"))
        assert c.post(URL, json={}, headers={"x-aegis-csrf": "0"}).status_code == 403
        path = ROOT + "governance/policies/core.benchmark"
        edit = dict(
            expected_version=1, password=data["password"], enabled=False, max_count=1
        )
        assert c.patch(path, json=edit).status_code == 200
        try:
            assert c.post(URL, json={}).status_code == 403
            assert not provider.calls
        finally:
            assert (
                c.patch(
                    path, json={**edit, "expected_version": 2, "enabled": True}
                ).status_code
                == 200
            )
    assert provider.closed


def test_resume_failure_export_and_isolation(cluster: Target, provider: Stub) -> None:
    with browser(cluster) as c:
        join(c)
        promote(c, cluster)
        r = c.post(URL, json={"category": "permission"})
        assert r.status_code == 200
        key = r.json()["id"]
        path = URL + "/" + key
        assert c.post(path, json={"offset": 0}).status_code == 200
        assert c.post(path, json={"offset": 0}).status_code == 409
        assert c.get(URL).json()[0]["attempted"] == 1
        assert provider.calls == ["status", "generate"]
        with browser(cluster) as other:
            join(other)
            promote(other, cluster)
            assert other.get(path).status_code == 404
            assert other.get(path + "?format=json&against=" + key).status_code == 404
            assert other.get(URL).json() == []
        provider.closed = False
        for i, attr in enumerate(["offline", "missing", "timeout"], 1):
            setattr(provider, attr, True)
            assert c.post(path, json={"offset": i}).status_code == 200
            setattr(provider, attr, False)
        d = c.get(path).json()
        assert [row["execution"] for row in d["run"]["rows"]] == [
            "completed",
            "runtime_offline",
            "model_missing",
            "provider_timeout",
        ]
        assert d["metrics"]["pending"] == 2
        for ext in ["md", "csv", "json"]:
            assert "configuration" in c.get(path + "?format=" + ext).json().lower()
        assert "OutputCanary" not in c.get(ROOT + "governance/events").text
    assert provider.closed
