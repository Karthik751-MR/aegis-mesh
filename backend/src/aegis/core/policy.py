"""Pure decision logic. Only trusted callers construct Facts for real operations."""

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)


class Decision(StrEnum):
    ALLOW = "ALLOW"
    DENY = "DENY"
    CONSENT = "REQUIRE_CONSENT"
    APPROVAL = "REQUIRE_APPROVAL"


class Rule(Closed):
    action: str
    name: str
    resource: Literal[
        "skill",
        "account",
        "policy",
        "request",
        "browser",
        "camera",
        "workspace",
        "model",
    ]
    permission: str
    roles: tuple[str, ...] = ("viewer", "operator", "administrator")
    sensitivity: Literal["private", "restricted"] = "private"
    reversible: bool = False
    consent: bool = False
    approval: bool = False
    prohibited: bool = False
    available: bool = False
    editable: bool = True

    @computed_field  # type: ignore[prop-decorator]
    @property
    def description(self) -> str:
        if self.prohibited:
            return "Blocked by the mandatory local-only and data protection rules."
        if self.action == DRAFT:
            return "An independent reviewer may attest to a revision ID. Contents remain private."
        if not self.available:
            return "Planning only. Requires a verified personal scope and a future adapter."
        return f"{self.name} within the authenticated account's authorized scope."

    @computed_field  # type: ignore[prop-decorator]
    @property
    def module(self) -> str:
        return self.action.split(".")[0]


OWN = "governance.own"
CONSENT = "consent.manage"
REVIEW = "requests.review"
MANAGE = "policy.manage"
DRAFT = "core.review_draft"
MARKERS = "rewind.markers"
PREVIEW = "rewind.preview"
CAMERA = "rewind.camera"
BROWSER = "ghost.observe"

RULES = {
    r.action: r
    for r in (
        Rule(
            action="core.recovery",
            name="Simulate synthetic recovery",
            resource="account",
            permission=OWN,
            roles=("operator", "administrator"),
            available=True,
        ),
        Rule(
            action="core.models",
            name="Inspect approved local models",
            resource="model",
            permission="ai.view",
            available=True,
        ),
        Rule(
            action="core.diagnostics",
            name="View local hardware diagnostics",
            resource="model",
            permission="ai.diagnostics",
            roles=("administrator",),
            available=True,
        ),
        Rule(
            action="core.generate",
            name="Generate untrusted synthetic text locally",
            resource="model",
            permission="ai.generate",
            roles=("operator", "administrator"),
            available=True,
        ),
        Rule(
            action="core.benchmark",
            name="Measure a fixed local benchmark case",
            resource="model",
            permission="ai.benchmark",
            roles=("administrator",),
            available=True,
        ),
        Rule(
            action="core.read",
            name="Read private skills",
            resource="skill",
            permission="skills.read",
            available=True,
        ),
        Rule(
            action="core.revise",
            name="Save a private skill revision",
            resource="skill",
            permission="skills.write",
            available=True,
        ),
        Rule(
            action="core.history",
            name="View personal governance history",
            resource="account",
            permission=OWN,
            available=True,
            editable=False,
        ),
        Rule(
            action="core.manage",
            name="Publish a policy revision after password verification",
            resource="policy",
            permission=MANAGE,
            roles=("administrator",),
            available=True,
            editable=False,
            sensitivity="restricted",
        ),
        Rule(
            action="core.review",
            name="Review an assigned request",
            resource="request",
            permission=REVIEW,
            roles=("operator", "administrator"),
            available=True,
            editable=False,
        ),
        Rule(
            action=DRAFT,
            name="Record a private draft review receipt",
            resource="skill",
            permission="skills.write",
            consent=True,
            approval=True,
            available=True,
        ),
        Rule(
            action="core.external",
            name="Send private data to an external model",
            resource="model",
            permission=OWN,
            prohibited=True,
            editable=False,
        ),
        Rule(
            action=BROWSER,
            name="Observe a supported browser tab",
            resource="browser",
            permission=CONSENT,
            consent=True,
            sensitivity="restricted",
        ),
        Rule(
            action="ghost.guide",
            name="Display guidance",
            resource="browser",
            permission=CONSENT,
            consent=True,
            reversible=True,
        ),
        Rule(
            action="ghost.demo",
            name="Create a procedural demonstration",
            resource="browser",
            permission=CONSENT,
            consent=True,
            approval=True,
        ),
        Rule(
            action="ghost.share",
            name="Share an approved skill",
            resource="skill",
            permission="skills.read",
            approval=True,
            consent=True,
        ),
        Rule(
            action=MARKERS,
            name="Preview, track markers and compare session references for two minutes",
            resource="camera",
            permission=CONSENT,
            roles=("operator", "administrator"),
            consent=True,
            sensitivity="restricted",
            available=True,
        ),
        Rule(
            action=PREVIEW,
            name="Preview one camera locally for up to two minutes",
            resource="camera",
            permission=CONSENT,
            roles=("operator", "administrator"),
            consent=True,
            sensitivity="restricted",
            available=True,
        ),
        Rule(
            action=CAMERA,
            name="Access the local camera",
            resource="camera",
            permission=CONSENT,
            consent=True,
            sensitivity="restricted",
        ),
        Rule(
            action="rewind.reference",
            name="Capture reference state",
            resource="camera",
            permission=CONSENT,
            consent=True,
        ),
        Rule(
            action="rewind.analyze",
            name="Analyze local objects",
            resource="camera",
            permission=CONSENT,
            consent=True,
        ),
        Rule(
            action="rewind.store",
            name="Store reference metadata",
            resource="camera",
            permission=CONSENT,
            consent=True,
            approval=True,
        ),
        *(
            Rule(
                action="echo." + kind,
                name=title,
                resource="workspace",
                permission=OWN,
                approval=kind != "read",
                reversible=kind in ("rename", "move"),
                prohibited=kind == "delete",
                editable=kind != "delete",
            )
            for kind, title in (
                ("read", "Read authorized files"),
                ("rename", "Rename files"),
                ("move", "Move files"),
                ("report", "Create a report"),
                ("batch", "Propose a batch operation"),
                ("rollback", "Request rollback"),
                ("delete", "Permanently delete files"),
            )
        ),
    )
}


class Policy(Closed):
    rule: Rule
    version: int = Field(default=1, ge=1, strict=True)
    enabled: bool = Field(default=True, strict=True)
    max_count: int = Field(default=1000, ge=1, le=1000, strict=True)


class Facts(Closed):
    model_config = ConfigDict(strict=True)
    action: str
    roles: tuple[str, ...]
    permissions: tuple[str, ...]
    owned: bool
    scoped: bool
    count: int = Field(default=1, ge=1, le=1000)
    consent: bool = False
    approved: bool = False
    changed: bool = False
    expired: bool = False
    verified: bool = False


class Verdict(Closed):
    decision: Decision
    reason: str
    explanation: str
    requirements: tuple[Decision, ...] = ()


def deny(reason: str, message: str) -> Verdict:
    return Verdict(decision=Decision.DENY, reason=reason, explanation=message)


def evaluate(f: Facts, policy: Policy | None) -> Verdict:
    rule = RULES.get(f.action)
    if not rule:
        return deny("UNKNOWN_ACTION", "No registered action.")
    if (
        not policy
        or policy.rule != rule
        or type(policy.enabled) is not bool
        or type(policy.version) is not int
        or type(policy.max_count) is not int
        or not 1 <= policy.max_count <= 1000
        or policy.version < 1
    ):
        return deny("INVALID_POLICY", "A valid matching policy is required.")
    if rule.prohibited:
        return deny(
            "BASELINE_DENY", "Mandatory local protections prohibit this operation."
        )
    if not policy.enabled:
        return deny("DISABLED", "This action is disabled by policy.")
    if (
        not set(rule.roles).intersection(f.roles)
        or rule.permission not in f.permissions
    ):
        return deny("PERMISSION", "A required role or permission is missing.")
    if not f.owned or not f.scoped:
        return deny(
            "SCOPE", "Only owned resources within the authorized scope are eligible."
        )
    if f.count > policy.max_count:
        return deny("LIMIT", "The proposal exceeds the policy resource limit.")
    if f.expired:
        return deny("EXPIRED", "The review window ended. Submit a fresh request.")
    if f.changed:
        return deny("CHANGED", "The approved scope changed. Request a new review.")
    if rule.action == "core.manage" and not f.verified:
        return deny("REAUTH", "Confirm your current password first.")
    missing = []
    if rule.consent and not f.consent:
        missing.append(Decision.CONSENT)
    if rule.approval and not f.approved:
        missing.append(Decision.APPROVAL)
    if missing:
        return Verdict(
            decision=missing[0],
            requirements=tuple(missing),
            reason="REQUIREMENTS",
            explanation=" and ".join(
                "Explicit owner consent"
                if d == Decision.CONSENT
                else "Independent review of the exact preview"
                for d in missing
            )
            + " required.",
        )
    if not rule.available:
        return deny(
            "UNAVAILABLE", "The adapter is unavailable. No execution is authorized."
        )
    return Verdict(
        decision=Decision.ALLOW,
        reason="SATISFIED",
        explanation="All policy requirements for this scope are satisfied.",
    )


class Scenario(Closed):
    action: str = Field(pattern=r"^[a-z]+\.[a-z_]+$", max_length=48)
    count: int = Field(default=1, ge=1, le=1000, strict=True)
    condition: Literal[
        "normal",
        "foreign",
        "unscoped",
        "revoked",
        "expired",
        "changed",
        "approved",
        "consented",
    ] = "normal"


def simulate(scenario: Scenario, policy: Policy | None) -> Verdict:
    mode = scenario.condition
    return evaluate(
        Facts(
            action=scenario.action,
            count=scenario.count,
            roles=("viewer",),
            permissions=(OWN, CONSENT, "skills.read", "skills.write"),
            owned=mode != "foreign",
            scoped=mode != "unscoped",
            changed=mode == "changed",
            expired=mode == "expired",
            approved=mode in ("changed", "approved"),
            consent=mode == "consented",
        ),
        policy,
    )


# Subscopes narrow existing rules. No new persisted grant or inferred camera consent.
VISUAL_SCOPES = {
    "evaluation": "core.benchmark",
    "registration": MARKERS,
    "description": "rewind.analyze",
    "question": "rewind.analyze",
    "inference": "rewind.analyze",
    "camera_analysis": "rewind.analyze",
}


def visual_scope(operation: str, action: str, *, browser_only: bool = False) -> bool:
    if VISUAL_SCOPES.get(operation) != action:
        return False
    return operation == "evaluation" or (operation == "registration" and browser_only)
