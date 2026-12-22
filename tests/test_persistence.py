import json
import os
from pathlib import Path

import pytest
from aegis.api.app import create_app
from aegis.config import Database, Settings
from aegis.core.db.connection import connect
from aegis.core.skills import validate
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

SECRET = "synthetic-canary-password"
SAMPLE = Path("docs/examples/board.aegis").read_bytes()


def test_config(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AEGIS_ENVIRONMENT", "test")
    monkeypatch.setenv("AEGIS_DB__PASSWORD", SECRET)
    monkeypatch.setenv("AEGIS_DB__PORT", "55001")
    config = Settings()
    assert config.db and config.db.port == 55001
    engine = connect(config.db)
    assert SECRET not in repr(engine) + repr(config) + config.model_dump_json()
    engine.dispose()


@pytest.mark.parametrize(
    "setting",
    [
        {"port": 0},
        {"port": 65536},
        {"timeout": 0},
        {"name": "bad-name"},
        {"host": "example.org"},
        {"pool_size": 0},
    ],
)
def test_invalid_config(setting: dict[str, object]) -> None:
    with pytest.raises(ValidationError) as error:
        Database.model_validate({**setting, "password": SECRET})
    assert SECRET not in str(error.value)


def test_unconfigured(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.chdir(tmp_path)
    for key in tuple(os.environ):
        if key.startswith("AEGIS_DB"):
            monkeypatch.delenv(key)
    with pytest.raises(ValidationError):
        Settings(environment="production")
    with TestClient(
        create_app(Settings(environment="test")), base_url="http://localhost"
    ) as client:
        assert client.get("/api/v1/readiness").json() == {
            "ready": False,
            "database": "unconfigured",
            "schema_status": "unknown",
        }


def test_unreachable(capsys: pytest.CaptureFixture[str]) -> None:
    config = Settings(
        environment="test", db=Database(port=1, password=SecretStr(SECRET))
    )
    with TestClient(create_app(config), base_url="http://localhost") as client:
        response = client.get("/api/v1/readiness")
        assert response.json() == {
            "ready": False,
            "database": "unavailable",
            "schema_status": "unknown",
        }
        assert client.get("/api/v1/health").status_code == 200
        assert SECRET not in response.text + capsys.readouterr().err


@pytest.mark.parametrize(
    "raw",
    [
        b"{}",
        b"\xff",
        b'{"name":"one","name":"two"}',
        b"[" * 20 + b"]" * 20,
        b" " * 262145,
        b"NaN",
        SAMPLE.replace(b'"move"', b'"execute"'),
        SAMPLE.replace(b'"markers"', b'"dom"'),
        SAMPLE.replace(b'"home"', b'"../home"'),
        SAMPLE.replace(b'"1.0"', b'"3.0"'),
        SAMPLE.replace(b'"revision": 1', b'"revision": 2'),
        SAMPLE.replace(b'"requires": []', b'"requires": ["orient"]'),
        SAMPLE.replace(
            b'"Check that the destination is free."', b'"<script>bad()</script>"'
        ),
        SAMPLE.replace(b'"target": "block"', b'"target": "missing"'),
        SAMPLE.replace(b'"verification": [', b'"verification": [],"extra": ['),
    ],
)
def test_invalid_import(raw: bytes) -> None:
    with pytest.raises(ValueError, match="Invalid skill document"):
        validate(raw)


def test_closed_skill_schema() -> None:
    assert validate(SAMPLE) == json.loads(SAMPLE)


def test_external_config_disables_managed_cluster(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(
        f"AEGIS_DB__PASSWORD={SECRET}\nAEGIS_DB__PORT=55431\n"
    )
    config = Settings()
    assert not config.managed and config.db and config.db.port == 55431


def test_deny_privileged_role() -> None:
    from unittest.mock import MagicMock

    from aegis.core.db.connection import check_runtime
    from sqlalchemy.exc import SQLAlchemyError

    conn = MagicMock()
    conn.cursor.return_value.__enter__.return_value.fetchone.return_value = (True,)
    with pytest.raises(SQLAlchemyError):
        check_runtime(conn, None)
    conn.close.assert_called_once()
