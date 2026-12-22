import pytest
from aegis.core.governance import PolicyEdit, Proposal
from aegis.core.policy import (
    BROWSER,
    CAMERA,
    DRAFT,
    RULES,
    Decision,
    Facts,
    Policy,
    Scenario,
    evaluate,
    simulate,
)
from pydantic import BaseModel, ValidationError


@pytest.mark.parametrize(
    "action,condition,outcome",
    [
        ("core.read", "normal", "ALLOW"),
        ("core.revise", "normal", "ALLOW"),
        ("core.read", "foreign", "SCOPE"),
        ("echo.move", "unscoped", "SCOPE"),
        ("echo.delete", "approved", "BASELINE_DENY"),
        ("core.external", "consented", "BASELINE_DENY"),
        ("echo.rename", "normal", "REQUIRE_APPROVAL"),
        ("echo.rename", "changed", "CHANGED"),
        ("echo.batch", "expired", "EXPIRED"),
        ("echo.batch", "approved", "UNAVAILABLE"),
        (CAMERA, "normal", "REQUIRE_CONSENT"),
        (BROWSER, "revoked", "REQUIRE_CONSENT"),
        (CAMERA, "consented", "UNAVAILABLE"),
        ("core.manage", "normal", "PERMISSION"),
        ("core.review", "normal", "PERMISSION"),
        ("other.command", "normal", "UNKNOWN_ACTION"),
    ],
)
def test_scenarios(action: str, condition: str, outcome: str) -> None:
    scenario = Scenario.model_validate(
        dict(action=action, condition=condition, count=50)
    )
    current = Policy(rule=RULES[action]) if action in RULES else None
    result = simulate(scenario, current)
    assert result == simulate(scenario, current)
    assert outcome in (result.reason, result.decision)


def test_requirements() -> None:
    p = Policy(rule=RULES[DRAFT])
    s = Scenario(action=DRAFT)
    assert simulate(s, p).requirements == (Decision.CONSENT, Decision.APPROVAL)
    assert simulate(Scenario(action=DRAFT, condition="approved"), p).requirements == (
        Decision.CONSENT,
    )
    assert simulate(Scenario(action=DRAFT, condition="consented"), p).requirements == (
        Decision.APPROVAL,
    )


def test_mandatory_rules() -> None:
    for action, r in RULES.items():
        p = Policy(rule=r)
        facts = Facts(
            action=action,
            roles=r.roles,
            permissions=(r.permission,),
            owned=True,
            scoped=True,
            approved=True,
            consent=True,
            verified=True,
        )
        assert evaluate(facts, p).decision == (
            Decision.ALLOW if r.available and not r.prohibited else Decision.DENY
        )
        for key, value in (
            ("owned", False),
            ("scoped", False),
            ("permissions", ()),
            ("roles", ()),
        ):
            assert (
                evaluate(facts.model_copy(update={key: value}), p).decision
                == Decision.DENY
            )
        for invalid in [
            None,
            p.model_copy(update={"enabled": False}),
            p.model_copy(update={"max_count": 0}),
            p.model_copy(
                update={"rule": r.model_copy(update={"permission": "forged"})}
            ),
        ]:
            assert evaluate(facts, invalid).decision == Decision.DENY


@pytest.mark.parametrize(
    "field",
    [
        "role",
        "owner",
        "approved",
        "verified",
        "risk",
        "expression",
        "scope",
        "session_id",
    ],
)
def test_injected_claims(field: str) -> None:
    cases: list[tuple[type[BaseModel], dict[str, object]]] = [
        (Scenario, dict(action=CAMERA)),
        (Proposal, dict(action=CAMERA)),
        (
            PolicyEdit,
            dict(expected_version=1, enabled=True, max_count=10, password="canary"),
        ),
    ]
    for model, inputs in cases:
        with pytest.raises(ValidationError):
            model.model_validate({**inputs, field: True})
