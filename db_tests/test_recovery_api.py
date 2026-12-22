"""Session and live policy checks with disposable PostgreSQL only."""

from typing import Any

from sqlalchemy import Engine

from db_tests.conftest import Target
from db_tests.test_ai_api import promote
from db_tests.test_auth import ROOT, browser, join

URL = ROOT + "recovery/"
body: dict[str, Any] = dict(
    state=dict(
        task_id="SyntheticCanary",
        state_id="s",
        version=1,
        kind="board",
        expected=[dict(id="A"), dict(id="B")],
        observed=[dict(id="B"), dict(id="A")],
    )
)
proposal = dict(body, proposal=[dict(type="SWAP", a=1, b=2)])


def test_identity_and_boundary(cluster: Target, runtime: Engine) -> None:
    with browser(cluster) as c:
        path = URL + "plan"
        assert c.post(path, json=body).status_code == 401
        join(c)
        assert c.post(path, json=body).status_code == 403
        promote(c, cluster, "operator")
        assert c.post(path, json=body, headers={"x-aegis-csrf": "0"}).status_code == 403
        invalid: list[dict[str, Any]] = [
            dict(owner_id="other"),
            dict(consent=True),
            dict(approved=True),
            dict(permissions=["governance.own"]),
            dict(limits={"states": 4097}),
        ]
        for fields in invalid:
            response = c.post(path, json={**body, **fields})
            assert (
                response.status_code == 422 and "SyntheticCanary" not in response.text
            )
        assert c.post(path, json={"data": "x" * 8192}).status_code == 413
        assert (
            c.post(
                path,
                content='{"state":{},"state":{}}',
                headers={"content-type": "application/json"},
            ).status_code
            == 422
        )
        assert (
            c.post(
                URL + "verify", json={**body, "proposal": [{"type": "DELETE"}]}
            ).status_code
            == 422
        )
        assert (
            c.post(
                URL + "verify", json={**body, "proposal": proposal["proposal"] * 129}
            ).status_code
            == 422
        )


def test_endpoints(cluster: Target, runtime: Engine) -> None:
    with browser(cluster) as c:
        join(c)
        promote(c, cluster, "operator")
        assert len(c.post(URL + "compare", json=body).json()["differences"]) == 2
        data = c.post(URL + "simulate", json=proposal).json()
        assert (
            data["original"]["semantic"] == "VERIFIED"
            and data["recommendation"] is None
        )
        for action in ("verify", "evaluate"):
            result = c.post(URL + action, json=proposal).json()
            assert result["source"] == "verified_proposal" and result["simulation_only"]
        assert (
            c.post(URL + "plan", json=body).json()["recommendation"]
            == proposal["proposal"]
        )
        preview = c.post(URL + "plan", json={**body, "preview_adapter": True}).json()
        assert (
            preview["deterministic"]["status"] == "CONSENT_REQUIRED"
            and preview["recommendation"] is None
        )
        assert "SyntheticCanary" not in c.get(ROOT + "governance/events").text


def test_policy_recheck(cluster: Target, runtime: Engine) -> None:
    with browser(cluster) as c:
        account = join(c)
        promote(c, cluster)
        path = ROOT + "governance/policies/core.recovery"
        edit = dict(
            expected_version=1,
            password=account["password"],
            enabled=False,
            max_count=1000,
        )
        assert c.patch(path, json=edit).status_code == 200
        try:
            assert c.post(URL + "evaluate", json=proposal).status_code == 403
        finally:
            assert (
                c.patch(
                    path, json={**edit, "expected_version": 2, "enabled": True}
                ).status_code
                == 200
            )
