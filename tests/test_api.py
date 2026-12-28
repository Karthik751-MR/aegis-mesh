from collections.abc import Iterator
from uuid import UUID

import pytest
from aegis.api.app import create_app
from aegis.config import Settings
from fastapi.testclient import TestClient
from pydantic import ValidationError


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(create_app(), base_url="http://localhost") as c:
        yield c


def test_lifespan() -> None:
    app = create_app()
    with TestClient(app, base_url="http://localhost") as c:
        assert app.state.ready
        assert c.get("/api/v1/health").json() == {"status": "ok"}
    assert not app.state.ready
    assert c.get("/api/v1/health").status_code == 503


def test_info(client: TestClient) -> None:
    assert client.get("/api/v1/info").json() == {
        "name": "Aegis Mesh",
        "version": "0.1.0",
        "phase": 3,
        "milestone": "03B.3C.3",
    }


def test_modules(client: TestClient) -> None:
    rows = client.get("/api/v1/modules").json()
    assert [r["id"] for r in rows] == ["core", "ghost", "rewind", "echo"]
    assert rows[0]["status"] == "partial" and rows[0]["available"]
    assert rows[2]["status"] == "partial" and rows[2]["available"]
    assert rows[1::2] == client.get("/api/v1/modules?status=planned").json()
    assert all(not r["available"] for r in rows[1::2])
    assert client.get("/api/v1/modules?status=unavailable").json() == []


@pytest.mark.parametrize("key", ["AEGIS_UI_ORIGIN", "AEGIS_LOG_LEVEL"])
def test_config(key: str, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(key, "SECRET")
    with pytest.raises(ValidationError) as error:
        Settings()
    assert "SECRET" not in str(error.value)


@pytest.mark.parametrize(
    ("url", "status"),
    [
        ("/SECRET", 404),
        ("/api/v1/modules?status=SECRET", 422),
        ("/api/v1/modules?token=SECRET", 422),
    ],
)
def test_redaction(client: TestClient, url: str, status: int) -> None:
    r = client.get(url)
    assert r.status_code == status
    assert "SECRET" not in r.text
    assert UUID(r.headers["x-request-id"]).version == 4
    assert (
        r.json()["request_id"]
        == r.headers["x-request-id"]
        != client.get(url).headers["x-request-id"]
    )


def test_cors(client: TestClient) -> None:
    origin = Settings().ui_origin
    assert (
        client.get("/api/v1/info", headers={"Origin": origin}).headers[
            "access-control-allow-origin"
        ]
        == origin
    )
    assert (
        "access-control-allow-origin"
        not in client.get(
            "/api/v1/info", headers={"Origin": "https://example.org"}
        ).headers
    )
    assert (
        client.get("/api/v1/info", headers={"Host": "example.org"}).status_code == 400
    )


def test_exception() -> None:
    app = create_app()

    @app.get("/broken")
    def broken() -> None:
        raise RuntimeError("SECRET")

    with TestClient(app, base_url="http://localhost") as c:
        r = c.get("/broken")
        assert (
            r.status_code == 500
            and "SECRET" not in r.text
            and r.json()["code"] == "internal_error"
        )


def test_openapi(client: TestClient) -> None:
    schema = client.get("/api/openapi.json").json()
    for path in ("vision/catalog", "vision/diagram/{index}"):
        assert set(schema["paths"]["/api/v1/ai/" + path]) == {"get"}
    assert set(schema["paths"]) == {
        "/api/v1/health",
        "/api/v1/info",
        "/api/v1/modules",
        *(f"/api/v1/rewind/preview/{p}" for p in ("start", "check", "stop")),
        "/api/v1/readiness",
        *(
            f"/api/v1/recovery/{p}"
            for p in ("compare", "simulate", "verify", "plan", "evaluate")
        ),
        *(
            f"/api/v1/ai/{p}"
            for p in (
                "status",
                "diagnostics",
                "vision/catalog",
                "vision/status",
                "vision/evaluate",
                "vision/objects/{fixture}",
                "vision/identify",
                "vision/preview/{index}",
                "vision/diagram/{index}",
                "generate",
                "recovery",
                "benchmark",
                "runs",
                "runs/{key}",
            )
        ),
        *(
            "/api/v1/governance/" + path
            for path in (
                "policies",
                "policies/{action}",
                "requests",
                "requests/{key}",
                "requests/{key}/{operation}",
                "consents",
                "consents/{key}/revoke",
                "events",
                "simulate",
            )
        ),
        *(
            "/api/v1/" + path
            for path in (
                "auth/register",
                "auth/login",
                "auth/logout",
                "auth/logout-all",
                "auth/me",
                "auth/sessions",
                "auth/sessions/{session_id}",
                "auth/events",
                "admin/events",
                "users/me",
                "users/me/change-password",
                "skills",
                "skills/{skill_id}",
                "skills/{skill_id}/revisions",
            )
        ),
    }


def test_log_privacy(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    import json

    from aegis.api.app import log

    lines: list[str] = []
    monkeypatch.setattr(log, "log", lambda level, message: lines.append(message))
    for path in ("health", "info"):
        response = client.get(
            f"/api/v1/{path}?secret=CANARY", headers={"Authorization": "CANARY"}
        )
        assert response.status_code == 422
        assert "CANARY" not in lines[-1]
        assert json.loads(lines[-1]) == {
            "event": "request",
            "status": 422,
            "request_id": response.headers["x-request-id"],
        }
