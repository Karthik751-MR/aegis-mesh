"""Trusted transitions. Only symbolic state changes are representable."""

from typing import Literal

from .compare import compare
from .state import (
    Action,
    Board,
    Insert,
    Procedure,
    Reorder,
    Resume,
    Rotate,
    State,
    Swap,
    Verify,
)


class Rejected(Exception):
    def __init__(
        self,
        status: Literal["UNSUPPORTED", "CONSTRAINT_VIOLATION", "PRECONDITION_FAILED"],
        reason: str,
    ):
        self.status = status
        self.reason = reason


def transition(s: State, action: Action) -> tuple[State, tuple[str, ...]]:
    if isinstance(s, Board) and isinstance(action, (Swap, Rotate)):
        slots = list(s.observed)
        indices = (action.a, action.b) if isinstance(action, Swap) else (action.slot,)
        if max(indices) > len(slots) or len(set(indices)) != len(indices):
            raise Rejected("PRECONDITION_FAILED", "Distinct in-range slots required.")
        if set(indices).intersection(s.locked):
            raise Rejected("CONSTRAINT_VIOLATION", "A selected slot is locked.")
        touched = tuple(p.id for i in indices if (p := slots[i - 1]) and p.id)
        if isinstance(action, Swap):
            a, b = sorted(indices)
            if s.edges is not None and (a, b) not in s.edges:
                raise Rejected("CONSTRAINT_VIOLATION", "Swap edge unavailable.")
            if not touched or (len(touched) < 2 and not s.vacancy):
                raise Rejected("PRECONDITION_FAILED", "Unsupported vacancy.")
            slots[a - 1], slots[b - 1] = slots[b - 1], slots[a - 1]
        else:
            p = slots[action.slot - 1]
            if not p or p.orientation is None or not action.delta:
                raise Rejected(
                    "PRECONDITION_FAILED", "Occupied slot and nonzero turn required."
                )
            slots[action.slot - 1] = p.model_copy(
                update={"orientation": (p.orientation + action.delta) % s.turns}
            )
        return s.model_copy(update={"observed": tuple(slots)}), touched
    if isinstance(s, Procedure) and isinstance(action, (Insert, Reorder)):
        work = list(s.observed)
        key = action.id
        if key in s.completed:
            raise Rejected("CONSTRAINT_VIOLATION", "Completed prefix is immutable.")
        if isinstance(action, Insert):
            if (
                key in work
                or key not in s.required()
                or len(work) + len(s.completed) >= 32
            ):
                raise Rejected(
                    "PRECONDITION_FAILED", "Insert only missing required steps."
                )
        else:
            if work.count(key) != 1 or work.index(key) == action.at - 1:
                raise Rejected(
                    "PRECONDITION_FAILED",
                    "Reorder a unique step to a different position.",
                )
            work.remove(key)
        at = action.at - 1
        steps = {t.id: t.requires for t in s.expected}
        if (
            at > len(work)
            or key not in steps
            or not set(steps[key]) <= set(s.completed + tuple(work[:at]))
        ):
            raise Rejected(
                "PRECONDITION_FAILED", "Invalid destination or unmet prerequisites."
            )
        work.insert(at, key)
        result = s.model_copy(update={"observed": tuple(work)})

        def violations(p: Procedure) -> set[tuple[str, str]]:
            return {(d.entity, d.kind) for d in compare(p).differences}

        if violations(result) - violations(s):
            raise Rejected(
                "CONSTRAINT_VIOLATION", "Introduces a new schedule violation."
            )
        return result, (key,)
    if not isinstance(s, (Procedure, Board)) and isinstance(action, (Resume, Verify)):
        required = "pending" if isinstance(action, Resume) else "verify_output"
        if not any(
            d.entity == action.id and d.kind == required and d.correction_supported
            for d in compare(s).differences
        ):
            raise Rejected(
                "PRECONDITION_FAILED", "No eligible operation. Repetition is forbidden."
            )
        records = tuple(
            r.model_copy(
                update={"status": "complete", "checkpoint": True, "output": "match"}
            )
            if r.id == action.id
            else r
            for r in s.observed
        )
        return s.model_copy(update={"observed": records}), (action.id,)
    raise Rejected("UNSUPPORTED", "Action unavailable in this domain.")
