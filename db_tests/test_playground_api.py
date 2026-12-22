"""Exercise the extra inference boundary without starting a model."""

import pytest
from sqlalchemy import Engine

from db_tests.conftest import Target
from db_tests.test_ai_api import AI, Fixture, promote
from db_tests.test_ai_api import target as target
from db_tests.test_auth import ROOT, join
from db_tests.test_recovery_api import body

url = AI + "recovery"


def test_board_privileges(target: Fixture, cluster: Target) -> None:
    c, provider = target
    assert c.post(url, json=body).status_code == 401
    join(c)
    assert c.post(url, json=body).status_code == 403
    promote(c, cluster, "operator")
    assert c.post(url, json=body, headers={"x-aegis-csrf": "0"}).status_code == 403
    cases: list[dict[str, object]] = [
        {"model": "other"},
        {"prompt": "canary"},
        {"proposal": []},
    ]
    for extra in cases:
        assert c.post(url, json={**body, **extra}).status_code == 422
    assert c.post(url, json={"data": "x" * 8192}).status_code == 413
    assert (
        c.post(
            url,
            content='{"state":{},"state":{}}',
            headers={"content-type": "application/json"},
        ).status_code
        == 422
    )
    assert not provider.calls
    result = c.post(url, json=body)
    assert result.status_code == 200 and result.json()["structure"] == "invalid"
    assert provider.calls == ["generate"]
    events = c.get(
        ROOT + "governance/events?correlation_id=" + result.headers["X-Request-ID"]
    )
    assert "OutputCanary" not in events.text and "SyntheticCanary" not in events.text
    assert "core.generate" in events.text and "core.recovery" in events.text


@pytest.mark.parametrize("action", ["core.recovery", "core.generate"])
def test_policy_gates(
    target: Fixture, cluster: Target, runtime: Engine, action: str
) -> None:
    c, provider = target
    user = join(c)
    promote(c, cluster)
    path = ROOT + "governance/policies/" + action
    rule = next(
        p
        for p in c.get(ROOT + "governance/policies").json()
        if p["rule"]["action"] == action
    )
    edit = dict(
        expected_version=rule["version"],
        password=user["password"],
        enabled=False,
        max_count=rule["max_count"],
    )
    assert c.patch(path, json=edit).status_code == 200
    try:
        assert c.post(url, json=body).status_code == 403 and not provider.calls
    finally:
        assert (
            c.patch(
                path,
                json={**edit, "enabled": True, "expected_version": rule["version"] + 1},
            ).status_code
            == 200
        )
