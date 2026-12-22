from uuid import uuid4

import pytest
from aegis.api.app import create_app
from aegis.config import Database, Settings
from aegis.core.auth import Attempts, Denied
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

ORIGIN = "http://127.0.0.1:5173"


@pytest.mark.parametrize(
    "path",
    [
        "auth/login",
        "auth/register",
        "auth/logout",
        "users/me/change-password",
        "skills",
    ],
)
def test_csrf(path: str) -> None:
    with TestClient(
        create_app(Settings(environment="test")), base_url=ORIGIN
    ) as client:
        for headers in (
            {"origin": ORIGIN},
            {"x-aegis-csrf": "1"},
            {"origin": "https://untrusted.example", "x-aegis-csrf": "1"},
        ):
            result = client.post("/api/v1/" + path, headers=headers, json={})
            assert result.status_code == 403
            assert "access-control-allow-origin" not in result.headers


def test_cors_and_limits() -> None:
    with TestClient(create_app(Settings(environment="test")), base_url=ORIGIN) as c:
        path = "/api/v1/auth/login"
        headers = {
            "origin": ORIGIN,
            "access-control-request-headers": "X-Aegis-CSRF, Content-Type",
            "access-control-request-method": "POST",
        }
        response = c.options(path, headers=headers)
        assert response.headers["access-control-allow-origin"] == ORIGIN
        assert response.headers["access-control-allow-credentials"] == "true"
        assert (
            c.options(
                path, headers={**headers, "origin": "https://untrusted.example"}
            ).status_code
            == 400
        )
        safe = {"origin": ORIGIN, "x-aegis-csrf": "1"}
        assert c.post(path, headers=safe, json={"email": "x" * 8192}).status_code == 413
        assert (
            c.post(path, headers=safe, data={"email": "synthetic"}).status_code == 415
        )
        assert c.get("/api/v1/auth/me").json() is None
        c.cookies.set("aegis_session", uuid4().hex)
        assert c.get("/api/v1/auth/me").status_code == 503


def test_production_https() -> None:
    db = Database(password=SecretStr(uuid4().hex), tls="verify-full")
    with pytest.raises(ValidationError):
        Settings(environment="production", db=db, ui_origin=ORIGIN)
    assert Settings(
        environment="production", db=db, ui_origin="https://localhost"
    ).secure_cookie


def test_source_window() -> None:
    attempts = Attempts()
    for i in range(60):
        attempts.check("one", str(i))
    with pytest.raises(Denied):
        attempts.check("one", "new")
    attempts.check("two", "new")
