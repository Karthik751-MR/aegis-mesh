"""Compare observed predicates only. Never infer causes from missing evidence."""

from typing import Literal

from aegis.core.policy import Closed

from .state import Board, Procedure, State


class Difference(Closed):
    id: str
    kind: str
    entity: str
    expected: str
    observed: str
    evidence: str
    correction_supported: bool
    clarification: bool
    severity: Literal["blocking", "difference"]


class Comparison(Closed):
    correct: tuple[str, ...]
    differences: tuple[Difference, ...]

    @property
    def uncertain(self) -> bool:
        return any(d.clarification for d in self.differences)

    @property
    def blocked(self) -> bool:
        return any(not d.correction_supported for d in self.differences)


def compare(s: State) -> Comparison:
    correct: list[str] = []
    differences: list[Difference] = []

    def add(
        kind: str,
        entity: str,
        want: object,
        got: object,
        ref: object,
        *,
        fix: bool = False,
        ask: bool = False,
    ) -> None:
        differences.append(
            Difference(
                id=f"{kind}:{entity}:{ref}",
                kind=kind,
                entity=entity,
                expected=str(want),
                observed=str(got),
                evidence=f"{s.state_id}@{s.version}/{ref}",
                correction_supported=fix,
                clarification=ask,
                severity="difference" if fix else "blocking",
            )
        )

    if s.evidence != "known" or s.confidence < 1:
        add(
            s.evidence if s.evidence != "known" else "unknown",
            s.task_id,
            "known",
            s.confidence,
            "snapshot",
            ask=True,
        )
    elif isinstance(s, Board):
        wanted = {
            p.id: (i, p.orientation) for i, p in enumerate(s.expected, 1) if p and p.id
        }
        seen = set()
        unknown = False
        for i, p in enumerate(s.observed, 1):
            if p is None:
                continue
            if p.id is None:
                add("unknown", f"slot-{i}", "identity", "unknown", i, ask=True)
                unknown = True
                continue
            key = p.id
            seen.add(key)
            if key not in wanted:
                add("unexpected", key, "absent", i, i)
                continue
            pos, angle = wanted[key]
            if pos != i:
                add(
                    "misplaced",
                    key,
                    pos,
                    i,
                    i,
                    fix=i not in s.locked and pos not in s.locked,
                )
            if p.orientation is None:
                add("unknown_orientation", key, angle, "unknown", i, ask=True)
            elif p.orientation != angle:
                add("orientation", key, angle, p.orientation, i, fix=i not in s.locked)
            elif pos == i:
                correct.append(key)
        if not unknown:
            for key in sorted(wanted.keys() - seen):
                add("missing", key, wanted[key][0], "absent", key)
    elif isinstance(s, Procedure):
        steps = {x.id: x for x in s.expected}
        done: set[str] = set()
        for i, key in enumerate(s.completed + s.observed, 1):
            if key in done:
                add("duplicate", key, "once", "repeated", i)
            elif key not in steps:
                add("unsupported_step", key, "registered", "extra", i)
            else:
                unmet = sorted(set(steps[key].requires) - done)
                if unmet:
                    add(
                        "dependency",
                        key,
                        unmet,
                        "not earlier",
                        i,
                        fix=i > len(s.completed),
                    )
                else:
                    correct.append(key)
            done.add(key)
        for key in sorted(s.required() - done):
            add("missing_step", key, "scheduled", "absent", key, fix=True)
    else:
        operations = {op.id: op for op in s.expected}
        for key in sorted(set(operations) | {r.id for r in s.observed}):
            records = [r for r in s.observed if r.id == key]
            if key not in operations:
                add("unexpected", key, "absent", "record", key)
            elif len(records) != 1:
                add(
                    "conflicting" if records else "unknown",
                    key,
                    1,
                    len(records),
                    key,
                    ask=True,
                )
            else:
                r = records[0]
                facts = f"{r.status}/{r.output}/checkpoint={r.checkpoint}"
                if r.status == "complete" and r.output == "match":
                    if r.checkpoint:
                        correct.append(key)
                    else:
                        add("verify_output", key, "checkpoint", facts, key, fix=True)
                elif (
                    r.status == "pending" and r.output == "absent" and not r.checkpoint
                ):
                    safe = operations[key].reversible
                    add("pending", key, "complete", facts, key, fix=safe, ask=not safe)
                else:
                    add(
                        "reconcile",
                        key,
                        "complete/match/checkpoint",
                        facts,
                        key,
                        ask=True,
                    )
    return Comparison(correct=tuple(sorted(correct)), differences=tuple(differences))
