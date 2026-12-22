"""Pure candidate construction. The verifier independently replays every candidate."""

from collections import deque
from dataclasses import dataclass
from threading import Event
from time import monotonic
from typing import Literal

from .compare import Comparison
from .state import (
    Action,
    Board,
    Insert,
    Limits,
    Plan,
    Procedure,
    Reorder,
    Resume,
    Rotate,
    State,
    Swap,
    Verify,
)


def swaps[T](start: tuple[T, ...], goal: tuple[T, ...]) -> list[tuple[int, int]]:
    """One-based minimum swaps for equal sets of distinct hashable labels."""
    positions = {key: i for i, key in enumerate(start)}
    if (
        len(start) != len(goal)
        or len(positions) != len(start)
        or positions.keys() != set(goal)
    ):
        raise ValueError("not a permutation")
    work = list(start)
    result = []
    for i, key in enumerate(goal):
        j = positions[key]
        if i != j:
            result.append((i + 1, j + 1))
            positions[work[i]] = j
            positions[key] = i
            work[i], work[j] = work[j], work[i]
    return result


type Search = Literal[
    "OPTIMAL_ACTION_COUNT",
    "FEASIBLE",
    "SEARCH_LIMIT_REACHED",
    "UNREACHABLE",
    "INSUFFICIENT_INFORMATION",
    "UNSUPPORTED",
    "CANCELLED",
    "NOT_REQUESTED",
]


@dataclass(frozen=True)
class Candidate:
    status: Search
    plan: Plan | None = None
    states: int = 0


type Key = tuple[str | None, ...]


def constrained(
    start: Key, goal: Key, board: Board, limits: Limits, cancel: Event
) -> Candidate:
    deadline = monotonic() + limits.milliseconds / 1000
    cap = min(
        limits.states, limits.memory_kib
    )  # reserve 1 KiB per state, including queue and parent
    edges = sorted(
        {
            (a, b)
            for a, b in board.edges or ()
            if a not in board.locked and b not in board.locked
        }
    )
    parents: dict[Key, tuple[Key, int, int] | None] = {start: None}
    queue = deque([(start, 0)])
    cut = False
    while queue:
        if cancel.is_set():
            return Candidate("CANCELLED", states=len(parents))
        if monotonic() >= deadline:
            return Candidate("SEARCH_LIMIT_REACHED", states=len(parents))
        key, depth = queue.popleft()
        if key == goal:
            path = []
            while (link := parents[key]) is not None:
                key, a, b = link
                path.append(Swap(a=a, b=b))
            return Candidate(
                "OPTIMAL_ACTION_COUNT", tuple(reversed(path)), len(parents)
            )
        for a, b in edges:
            work = list(key)
            work[a - 1], work[b - 1] = work[b - 1], work[a - 1]
            child = tuple(work)
            if child in parents:
                continue
            if depth == limits.depth:
                cut = True
                continue
            if len(parents) >= cap:
                return Candidate("SEARCH_LIMIT_REACHED", states=len(parents))
            parents[child] = (key, a, b)
            queue.append((child, depth + 1))
    return Candidate(
        "SEARCH_LIMIT_REACHED" if cut else "UNREACHABLE", states=len(parents)
    )


def schedule(s: Procedure) -> Plan:
    steps = {t.id: set(t.requires) for t in s.expected}
    todo = s.required() - set(s.completed)
    done = set(s.completed)
    work = list(s.observed)
    actions: list[Action] = []
    while todo:
        at = len(done) - len(s.completed)
        key = work[at] if at < len(work) else min(todo)
        # Keep the current order unless a prerequisite must come first.
        while unmet := steps[key] - done:
            key = next((k for k in work if k in unmet), min(unmet))
        if key not in work:
            actions.append(Insert(id=key, at=at + 1))
            work.insert(at, key)
        elif work[at] != key:
            actions.append(Reorder(id=key, at=at + 1))
            work.insert(at, work.pop(work.index(key)))
        done.add(key)
        todo.remove(key)
    return tuple(actions)


def plan(s: State, diff: Comparison, limits: Limits, cancel: Event) -> Candidate:
    if cancel.is_set():
        return Candidate("CANCELLED")
    if diff.uncertain:
        return Candidate("INSUFFICIENT_INFORMATION")
    if not diff.differences:
        return Candidate("OPTIMAL_ACTION_COUNT", ())
    if diff.blocked:
        return Candidate("UNREACHABLE" if isinstance(s, Board) else "UNSUPPORTED")
    if isinstance(s, Procedure):
        return Candidate("FEASIBLE", schedule(s))
    if not isinstance(s, Board):
        return Candidate(
            "OPTIMAL_ACTION_COUNT",
            tuple(
                Verify(id=d.entity)
                if d.kind == "verify_output"
                else Resume(id=d.entity)
                for d in diff.differences
            ),
        )
    start = tuple(p.id if p else None for p in s.observed)
    goal = tuple(p.id if p else None for p in s.expected)
    route = (
        constrained(start, goal, s, limits, cancel)
        if s.edges is not None
        else Candidate(
            "OPTIMAL_ACTION_COUNT", tuple(Swap(a=a, b=b) for a, b in swaps(start, goal))
        )
    )
    if route.plan is None:
        return route
    actions = list(route.plan)
    angles = {p.id: p.orientation for p in s.observed if p}
    for i, p in enumerate(s.expected, 1):
        if p:
            current = angles[p.id]
            assert current is not None and p.orientation is not None
            clockwise = (p.orientation - current) % s.turns
            delta = 1 if clockwise <= s.turns - clockwise else -1
            actions.extend(
                Rotate(slot=i, delta=delta)
                for _ in range(min(clockwise, s.turns - clockwise))
            )
    return Candidate(route.status, tuple(actions), route.states)
