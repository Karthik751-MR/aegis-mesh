"""Independent distance oracle and public recovery contract checks."""

from collections import deque
from itertools import combinations
from math import factorial
from random import Random
from threading import Event
from typing import Any

import pytest
from aegis.core.policy import CONSENT, OWN, RULES, Policy
from aegis.core.recovery.compare import compare
from aegis.core.recovery.engine import RECOVERY, Report, Scope, assess, cost
from aegis.core.recovery.planner import swaps
from aegis.core.recovery.state import (
    Insert,
    Plan,
    Problem,
    Proposal,
    Reorder,
    Resume,
    Rotate,
    Swap,
    Verify,
    Weights,
)
from pydantic import ValidationError

from scripts.hybrid import proposal, render, synthetic


def independently_apply(start: tuple[int, ...], goal: tuple[int, ...]) -> int:
    saved = tuple(list(start))
    path = swaps(start, goal)
    work = list(start)
    for a, b in path:
        assert a != b and 1 <= a <= len(work) and 1 <= b <= len(work)
        assert work[a - 1] != goal[a - 1] and work[b - 1] != goal[b - 1]
        work[a - 1], work[b - 1] = work[b - 1], work[a - 1]
    assert tuple(work) == goal and start == saved
    return len(path)


@pytest.mark.parametrize("n", [6, 7, 8])
def test_exhaustive_independent_bfs(n: int) -> None:
    goal = tuple(range(n))
    queue = deque([goal])
    distance = {goal: 0}
    edges = list(combinations(range(n), 2))
    while queue:
        current = queue.popleft()
        assert independently_apply(current, goal) == distance[current]
        work = list(current)
        for a, b in edges:
            work[a], work[b] = work[b], work[a]
            child = tuple(work)
            work[a], work[b] = work[b], work[a]
            if child not in distance:
                distance[child] = distance[current] + 1
                queue.append(child)
    assert len(distance) == factorial(n)


def test_random_target_and_observation() -> None:
    rng = Random(42)
    for n in range(9, 33):
        for _ in range(25):
            goal = tuple(rng.sample(range(n), n))
            start = tuple(rng.sample(range(n), n))
            assert independently_apply(start, goal) <= n - 1


@pytest.mark.parametrize("bad", [(1, 1), (1, 3), (1,)])
def test_not_permutation(bad: tuple[int, ...]) -> None:
    with pytest.raises(ValueError):
        swaps(bad, (1, 2))


def board(start: str = "BAC", goal: str = "ABC", **options: Any) -> dict[str, Any]:
    return {
        **proposal("test", list(goal), list(start), "[]").state.model_dump(),
        **options,
    }


def run(
    state: dict[str, Any], actions: Plan = (), scope: Scope | None = None, **kw: Any
) -> Report:
    request = Proposal.model_validate(dict(state=state, proposal=actions, **kw))
    return assess(request, scope or synthetic(), Event())


def test_snapshot_equality_and_version() -> None:
    p = Problem.model_validate(dict(state=board()))
    q = Problem.model_validate_json(p.model_dump_json())
    assert p == q and hash(p) == hash(q)
    newer = q.state.model_copy(update={"version": 2})
    assert newer != p.state
    assert (
        compare(newer).differences[0].evidence
        != compare(p.state).differences[0].evidence
    )
    with pytest.raises(ValidationError):
        q.state.version = 3


@pytest.mark.parametrize(
    "change",
    [
        dict(observed=[{"id": "A"}] * 3),
        dict(turns=5),
        dict(expected=[None] * 3),
        dict(locked=[0]),
        dict(edges=[[2, 1]]),
        dict(confidence=2),
        dict(version=True),
        dict(observed=[{"id": "D", "orientation": 2}, None, None]),
    ],
)
def test_invalid_states(change: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        run(board(**change))


@pytest.mark.parametrize(
    "action",
    [
        dict(type="EXECUTE"),
        dict(type="SWAP", a=True, b=1),
        dict(type="SWAP", a=0, b=1),
        dict(type="SWAP", a=1, b=2, approved=True),
        dict(type="ROTATE", slot=2, delta="1"),
    ],
)
def test_closed_actions(action: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        Proposal.model_validate(dict(state=board(), proposal=[action]))


def test_unknown_vs_missing() -> None:
    unknown = run(board(observed=[{"id": None}, {"id": "B"}, {"id": "C"}]))
    assert [d.kind for d in unknown.initial.differences] == ["unknown"]
    assert (
        unknown.search == "INSUFFICIENT_INFORMATION" and unknown.recommendation is None
    )
    absent = run(board(observed=[None, {"id": "X"}, {"id": "C"}]))
    assert sorted(d.kind for d in absent.initial.differences) == [
        "missing",
        "missing",
        "unexpected",
    ]
    assert absent.search == "UNREACHABLE"


@pytest.mark.parametrize(
    "detail",
    [
        dict(evidence="ambiguous"),
        dict(evidence="conflicting"),
        dict(confidence=0.9),
        dict(observed=[{"id": "A", "orientation": None}, None, None]),
    ],
)
def test_uncertainty(detail: dict[str, Any]) -> None:
    r = run(board(**detail), (Swap(a=1, b=2),))
    assert (
        r.original
        and r.original.semantic == "INSUFFICIENT_INFORMATION"
        and r.original.applied == 0
        and r.recommendation is None
    )


def test_empty_slot() -> None:
    r = run(
        board(expected=[None, {"id": "B"}], observed=[{"id": "B"}, None], vacancy=True)
    )
    assert r.recommendation == (Swap(a=1, b=2),)


def test_wrong_action_and_fallback() -> None:
    req = proposal("synthetic", list("ABC"), list("AbC"), '["swap 2 3"]')
    saved = req.model_dump_json()
    r = assess(req, synthetic(), Event())
    assert (
        r.original
        and r.original.semantic == "GOAL_NOT_REACHED"
        and r.original.disturbed == ("C",)
    )
    assert r.recommendation and render(r.recommendation) == '["flip 2"]'
    assert (
        req.model_dump_json() == saved
        and r.deterministic
        and r.deterministic.semantic == "VERIFIED"
    )


def test_shortest_turn() -> None:
    r = run(board("A", "A", turns=4, observed=[dict(id="A", orientation=3)]))
    assert r.recommendation == (Rotate(slot=1, delta=1),)
    assert run(
        board("A", "A", turns=4, expected=[dict(id="A", orientation=3)])
    ).recommendation == (Rotate(slot=1, delta=-1),)


def test_valid_alternative() -> None:
    alternate = (Swap(a=2, b=3), Swap(a=1, b=2))
    r = run(board("BCA"), alternate)
    assert r.source == "verified_proposal" and r.recommendation == alternate


def test_zero_and_redundant_actions() -> None:
    assert run(board("ABC")).recommendation == ()
    r = run(board("ABC"), (Swap(a=1, b=2),) * 4)
    assert (
        r.original and r.original.redundant_actions == 4 and r.original.lower_cost_known
    )
    assert r.original.status == "VALID_BUT_SUBOPTIMAL" and r.recommendation == ()


def test_partial_and_failed_intermediate() -> None:
    move = Swap(a=1, b=2)
    r = run(board("BACD", "ABDC"), (move,))
    assert r.original and r.original.semantic == "GOAL_NOT_REACHED"
    r = run(board(), (move, Swap(a=1, b=4), move))
    assert (
        r.original
        and r.original.applied == 1
        and r.original.semantic == "PRECONDITION_FAILED"
    )
    assert r.source == "deterministic"


def test_locked_and_forbidden_actions() -> None:
    for fields in (dict(locked=[1]), dict(edges=[[2, 3]])):
        r = run(board(**fields), (Swap(a=1, b=2),))
        assert (
            r.original
            and r.original.semantic == "CONSTRAINT_VIOLATION"
            and r.search == "UNREACHABLE"
        )
    r = run(board(), (Resume(id="x"),))
    assert r.original and r.original.semantic == "UNSUPPORTED"


def test_constrained_shortest() -> None:
    r = run(board("CBA", edges=[[1, 2], [2, 3]]))
    assert (
        r.recommendation
        and len(r.recommendation) == 3
        and r.search == "OPTIMAL_ACTION_COUNT"
    )
    assert r.deterministic and r.deterministic.disturbed == ("B",)


@pytest.mark.parametrize("limits", [dict(states=1), dict(depth=1), dict(memory_kib=1)])
def test_limits(limits: dict[str, int]) -> None:
    r = run(board("CBA", edges=[[1, 2], [2, 3]]), limits=limits)
    assert r.search == "SEARCH_LIMIT_REACHED" and r.recommendation is None


def test_time_limit(monkeypatch: pytest.MonkeyPatch) -> None:
    values = iter([0.0, 1.0])
    monkeypatch.setattr("aegis.core.recovery.planner.monotonic", lambda: next(values))
    assert run(board(edges=[[1, 2]])).search == "SEARCH_LIMIT_REACHED"


def test_cancel() -> None:
    event = Event()
    event.set()
    r = assess(proposal("demo", ["A"], ["a"], '["flip 1"]'), synthetic(), event)
    assert r.search == "CANCELLED" and r.recommendation is None


def test_weighted_cost() -> None:
    w = Weights(time=1, risk=3, disruption=5, estimated_ms=30000, risk_milli=500)
    assert cost(2, 1, w).total_units == 11 * 60000
    assert cost(1, 0, Weights()).time_minutes is None
    for data in (
        dict(time=-1),
        dict(action=0),
        dict(time=1),
        dict(risk=1),
        dict(risk_milli=1001),
    ):
        with pytest.raises(ValidationError):
            Weights.model_validate(data)


def procedure(*observed: str, completed: tuple[str, ...] = ()) -> dict[str, Any]:
    return dict(
        kind="procedure",
        task_id="p",
        state_id="s",
        version=1,
        expected=[
            dict(id="A"),
            dict(id="B", requires=["A"]),
            dict(id="C"),
            dict(id="D", optional=True),
        ],
        observed=observed,
        completed=completed,
    )


def test_dependencies_and_completed_prefix() -> None:
    assert run(procedure("C", "A", "B")).recommendation == ()
    assert run(procedure("A", "B", "C", "D")).recommendation == ()
    assert run(procedure("B", "A", "C")).recommendation == (Reorder(id="A", at=1),)
    assert run(procedure("C", completed=("A",))).recommendation == (
        Insert(id="B", at=2),
    )
    assert run(procedure("A", "C", completed=("B",))).recommendation is None
    r = run(procedure("C", "B"), (Insert(id="A", at=3),))
    assert (
        r.original
        and r.original.semantic == "GOAL_NOT_REACHED"
        and r.deterministic
        and r.deterministic.eligible
    )


def test_optional_closure() -> None:
    s = procedure("B", "C")
    s["expected"][0]["optional"] = True
    assert run(s).recommendation == (Insert(id="A", at=1),)


def test_extra_duplicate_cycle() -> None:
    r = run(procedure("A", "A", "B", "C", "X"))
    assert [d.kind for d in r.initial.differences] == [
        "duplicate",
        "unsupported_step",
    ] and r.recommendation is None
    for dep in ("B", "X"):
        s = procedure()
        s["expected"][0]["requires"] = [dep]
        with pytest.raises(ValidationError):
            run(s)


def workflow(
    status: str = "pending",
    output: str = "absent",
    checkpoint: bool = False,
    reversible: bool = True,
) -> dict[str, Any]:
    return dict(
        kind="workflow",
        task_id="w",
        state_id="s",
        version=1,
        expected=[dict(id="A", reversible=reversible)],
        observed=[dict(id="A", status=status, output=output, checkpoint=checkpoint)],
    )


def test_workflow_safe_resume_and_verify() -> None:
    resume = Resume(id="A")
    r = run(workflow(), (resume, resume))
    assert (
        r.recommendation == (resume,)
        and r.original
        and r.original.semantic == "PRECONDITION_FAILED"
    )
    assert run(workflow("complete", "match")).recommendation == (Verify(id="A"),)
    r = run(workflow("complete", "match", True), (resume,))
    assert r.recommendation == () and r.original and r.original.applied == 0


@pytest.mark.parametrize(
    "state",
    [
        workflow("failed"),
        workflow("partial", "match"),
        workflow("complete", "absent", True),
        workflow("complete", "conflict", True),
        workflow("pending", "unknown"),
        workflow(checkpoint=True),
        workflow(reversible=False),
    ],
)
def test_reconciliation(state: dict[str, Any]) -> None:
    r = run(state, (Resume(id="A"),))
    assert (
        r.initial.uncertain
        and r.recommendation is None
        and r.original
        and not r.original.applied
    )


def test_missing_and_duplicate_records() -> None:
    s = workflow()
    s["observed"] *= 2
    assert run(s).initial.differences[0].kind == "conflicting"
    s["observed"] = []
    assert run(s).initial.differences[0].kind == "unknown"


def test_semantics_cannot_grant_authority() -> None:
    scope = synthetic()
    for policy in (
        None,
        Policy(rule=RULES[RECOVERY], enabled=False),
        Policy(rule=RULES["echo.delete"]),
    ):
        r = run(board(), (Swap(a=1, b=2),), Scope(scope.facts, policy))
        assert (
            r.original
            and r.original.semantic == "VERIFIED"
            and r.original.status == "GOVERNANCE_DENIED"
            and r.recommendation is None
        )
    limited = Scope(scope.facts, Policy(rule=RULES[RECOVERY], max_count=1))
    assert run(board("BCA"), scope=limited).recommendation is None


def test_consent_and_approval() -> None:
    for state, action, status in [
        (board(), "rewind.analyze", "CONSENT_REQUIRED"),
        (workflow(), "echo.batch", "APPROVAL_REQUIRED"),
    ]:
        facts = synthetic().facts.model_copy(update={"permissions": (OWN, CONSENT)})
        scope = Scope(
            facts, synthetic().policy, {state["kind"]: Policy(rule=RULES[action])}
        )
        r = run(state, scope=scope, preview_adapter=True)
        assert (
            r.deterministic
            and r.deterministic.status == status
            and r.recommendation is None
        )


@pytest.mark.parametrize(
    "bad", ['["flip 0"]', '["run"]', '["swap 1 2",true]', '"flip 1"']
)
def test_strict_replay(bad: str) -> None:
    with pytest.raises(ValueError):
        proposal("demo", ["A"], ["a"], bad)


def test_concurrent_cancellation_and_cleanup(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio
    from threading import BoundedSemaphore
    from types import SimpleNamespace

    from aegis.api import recovery
    from aegis.core.auth import Denied
    from aegis.core.recovery.engine import Scope
    from fastapi import Request

    slots = BoundedSemaphore(2)
    app = SimpleNamespace(state=SimpleNamespace(recovery_slots=slots))
    stopped = Event()

    async def receive() -> dict[str, Any]:
        return {"type": "http.disconnect"}

    def slow(problem: Problem, scope: Scope, cancel: Event, planning: bool) -> Report:
        if cancel.wait(1):
            stopped.set()
        return assess(problem, scope, cancel, planning=planning)

    async def exercise() -> None:
        request = Request({"type": "http", "app": app}, receive)
        problem = Problem.model_validate(dict(state=board()))
        monkeypatch.setattr(recovery, "assess", slow)
        tasks = [
            asyncio.create_task(recovery.bounded(request, problem, synthetic()))
            for _ in range(2)
        ]
        await asyncio.sleep(0)
        with pytest.raises(Denied) as full:
            await recovery.bounded(request, problem, synthetic())
        assert full.value.status == 429
        results = await asyncio.gather(*tasks, return_exceptions=True)
        assert all(isinstance(exc, Denied) and exc.status == 499 for exc in results)
        assert stopped.is_set() and slots.acquire(False) and slots.acquire(False)
        slots.release()
        slots.release()

    asyncio.run(exercise())


def test_canonicalization() -> None:
    a = board(locked=[3, 1], edges=[[1, 2], [1, 3]])
    b = board(locked=[1, 3], edges=[[1, 3], [1, 2]])
    assert Problem.model_validate(dict(state=a)) == Problem.model_validate(
        dict(state=b)
    )


def test_weighted_tie_break_by_disruption() -> None:
    # Both three-swap paths exchange endpoints. Only one disturbs protected B.
    s = board("CBAe", "ABCE", edges=[[1, 2], [2, 3], [1, 4], [3, 4]])
    alternate = (
        Swap(a=1, b=4),
        Swap(a=3, b=4),
        Swap(a=1, b=4),
        Rotate(slot=4, delta=1),
    )
    r = run(s, alternate, weights=dict(disruption=5))
    assert (
        r.recommendation == alternate
        and r.deterministic
        and r.deterministic.lower_cost_known
    )
    assert r.original and r.original.disturbed == ()


def test_zero_or_wrong_action_and_locked_rotation() -> None:
    r = run(board("a", "A", locked=[1]), (Rotate(slot=1, delta=1),))
    assert r.original and r.original.semantic == "CONSTRAINT_VIOLATION"
    for action in (Swap(a=1, b=1), Rotate(slot=1, delta=0)):
        check = run(board(), (action,)).original
        assert check and check.semantic == "PRECONDITION_FAILED"
