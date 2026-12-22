"""Verify both candidates against the same observation and policy snapshot."""

from dataclasses import dataclass, field
from threading import Event
from typing import Literal

from aegis.core.policy import Closed, Decision, Facts, Policy, Verdict, evaluate

from .compare import Comparison, compare
from .planner import Candidate, Search, plan
from .simulation import Rejected, transition
from .state import Plan, Problem, Proposal, State, Weights

RECOVERY = "core.recovery"
ADAPTERS = {
    "board": "rewind.analyze",
    "procedure": "ghost.guide",
    "workflow": "echo.batch",
}


@dataclass(frozen=True)
class Scope:
    facts: Facts
    policy: Policy | None
    adapters: dict[str, Policy | None] = field(default_factory=dict)

    def decision(self, problem: Problem, count: int) -> Verdict:
        facts = self.facts.model_copy(
            update={"action": RECOVERY, "count": max(count, 1)}
        )
        verdict = evaluate(facts, self.policy)
        if problem.preview_adapter and verdict.decision == Decision.ALLOW:
            return evaluate(
                facts.model_copy(update={"action": ADAPTERS[problem.state.kind]}),
                self.adapters.get(problem.state.kind),
            )
        return verdict


class Cost(Closed):
    actions: int
    time_minutes: float | None
    disruptions: int
    risk: float | None
    total_units: int


def cost(n: int, disruptions: int, w: Weights) -> Cost:
    ms = None if w.estimated_ms is None else min(60000, w.estimated_ms) * n
    risk = None if w.risk_milli is None else w.risk_milli * n
    return Cost(
        actions=n,
        time_minutes=None if ms is None else ms / 60000,
        disruptions=disruptions,
        risk=None if risk is None else risk / 1000,
        total_units=60000 * (n * w.action + w.disruption * disruptions)
        + w.time * (ms or 0)
        + 60 * w.risk * (risk or 0),
    )


type Semantic = Literal[
    "VERIFIED",
    "NO_ACTION_REQUIRED",
    "PRECONDITION_FAILED",
    "CONSTRAINT_VIOLATION",
    "UNSUPPORTED",
    "INSUFFICIENT_INFORMATION",
    "GOAL_NOT_REACHED",
    "CANCELLED",
]
type Status = (
    Semantic
    | Literal[
        "GOVERNANCE_DENIED",
        "CONSENT_REQUIRED",
        "APPROVAL_REQUIRED",
        "VALID_BUT_SUBOPTIMAL",
    ]
)


class Effect(Closed):
    affected: tuple[str, ...]
    simulated_inverse: Literal[
        "swap_again", "opposite_turn", "restore_schedule", "restore_record"
    ]
    unit_cost: Literal[1] = 1
    permission: Literal["core.recovery"] = "core.recovery"
    remaining_errors: int


class Check(Closed):
    effects: tuple[Effect, ...]
    actions: Plan
    semantic: Semantic
    status: Status
    explanation: str
    applied: int
    predicted: State
    remaining: Comparison
    governance: Verdict
    cost: Cost | None
    changed: tuple[str, ...]
    disturbed: tuple[str, ...]
    repeated_states: int
    redundant_actions: int
    lower_cost_known: bool = False

    @property
    def eligible(self) -> bool:
        return self.status in ("VERIFIED", "NO_ACTION_REQUIRED", "VALID_BUT_SUBOPTIMAL")


class Report(Closed):
    initial: Comparison
    original: Check | None
    deterministic: Check | None
    recommendation: Plan | None
    source: Literal["verified_proposal", "deterministic", "abstain"]
    search: Search
    searched_states: int
    permission: str
    simulation_only: Literal[True] = True


def verify(problem: Problem, actions: Plan, scope: Scope, cancel: Event) -> Check:
    state = problem.state
    diff = compare(state)
    protected = set(diff.correct)
    changed: set[str] = set()
    disturbed: set[str] = set()
    effects: list[Effect] = []
    history = {state: 0}
    applied = repeated = disruptions = redundant = 0
    semantic: Semantic = "GOAL_NOT_REACHED"
    reason = "Target predicates remain unsatisfied."
    if diff.uncertain:
        semantic = "INSUFFICIENT_INFORMATION"
        reason = "Resolve unknown or conflicting evidence before planning."
    else:
        for action in actions:
            if cancel.is_set():
                semantic = "CANCELLED"
                reason = "Simulation interrupted."
                break
            try:
                state, touched = transition(state, action)
            except Rejected as exc:
                semantic = exc.status
                reason = exc.reason
                break
            applied += 1
            changed.update(touched)
            previous = set(diff.correct)
            diff = compare(state)
            effects.append(
                Effect(
                    affected=touched,
                    simulated_inverse="swap_again"
                    if action.type == "SWAP"
                    else "opposite_turn"
                    if action.type == "ROTATE"
                    else "restore_schedule"
                    if state.kind == "procedure"
                    else "restore_record",
                    remaining_errors=len(diff.differences),
                )
            )
            losses = (protected & previous) - set(diff.correct)
            disruptions += len(losses)
            disturbed.update(losses)
            if state in history:
                repeated += 1
                redundant += len(history) - history[state]
                # Remove the closed walk so nested loops are counted only once.
                history = {k: v for k, v in history.items() if v < history[state]}
            history[state] = len(history)
        else:
            if not diff.differences:
                semantic = "VERIFIED" if actions else "NO_ACTION_REQUIRED"
                reason = "All simulated target predicates hold."
    governance = scope.decision(problem, len(actions))
    status: Status = semantic
    if governance.decision == Decision.CONSENT:
        status = "CONSENT_REQUIRED"
    elif governance.decision == Decision.APPROVAL:
        status = "APPROVAL_REQUIRED"
    elif governance.decision != Decision.ALLOW:
        status = "GOVERNANCE_DENIED"
    return Check(
        effects=tuple(effects),
        actions=actions,
        semantic=semantic,
        status=status,
        explanation=reason,
        applied=applied,
        predicted=state,
        remaining=diff,
        governance=governance,
        cost=cost(applied, disruptions, problem.weights)
        if applied == len(actions) and not diff.uncertain
        else None,
        changed=tuple(sorted(changed)),
        disturbed=tuple(sorted(disturbed)),
        repeated_states=repeated,
        redundant_actions=redundant,
    )


def assess(
    problem: Problem, scope: Scope, cancel: Event, *, planning: bool = True
) -> Report:
    initial = compare(problem.state)
    original = (
        verify(problem, problem.proposal, scope, cancel)
        if isinstance(problem, Proposal)
        else None
    )
    route = (
        plan(problem.state, initial, problem.limits, cancel)
        if planning
        else Candidate("NOT_REQUESTED")
    )
    candidate = (
        verify(problem, route.plan, scope, cancel) if route.plan is not None else None
    )
    selected = original if original and original.eligible else None
    if candidate and candidate.eligible and candidate.cost:
        if not selected:
            selected = candidate
        elif selected.cost and candidate.cost.total_units < selected.cost.total_units:
            original = selected.model_copy(
                update={
                    "status": "VALID_BUT_SUBOPTIMAL",
                    "lower_cost_known": True,
                    "redundant_actions": max(
                        selected.redundant_actions,
                        len(selected.actions) - len(candidate.actions),
                    ),
                }
            )
            selected = candidate
        elif selected.cost and candidate.cost.total_units > selected.cost.total_units:
            candidate = candidate.model_copy(
                update={"status": "VALID_BUT_SUBOPTIMAL", "lower_cost_known": True}
            )
    if cancel.is_set() or not planning:
        selected = None
    return Report(
        initial=initial,
        original=original,
        deterministic=candidate,
        recommendation=selected.actions if selected else None,
        source="abstain"
        if selected is None
        else "deterministic"
        if selected is candidate
        else "verified_proposal",
        search=route.status,
        searched_states=route.states,
        permission=ADAPTERS[problem.state.kind]
        if problem.preview_adapter
        else RECOVERY,
    )
