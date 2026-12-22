"""Explicit offline G1 replay. Private output stays beside the original F1 checkpoint."""

import json
import re
import sys
from statistics import median
from threading import Event
from time import perf_counter_ns
from uuid import uuid4

from aegis.core.policy import OWN, RULES, Facts, Policy
from aegis.core.recovery.engine import RECOVERY, Scope, assess
from aegis.core.recovery.state import Action, Board, Piece, Plan, Proposal, Rotate, Swap


def synthetic() -> Scope:
    return Scope(
        Facts(
            action=RECOVERY,
            roles=("operator",),
            permissions=(OWN,),
            owned=True,
            scoped=True,
        ),
        Policy(rule=RULES[RECOVERY]),
    )


def pieces(values: list[str]) -> tuple[Piece, ...]:
    if not all(re.fullmatch("[A-Za-z]", v) for v in values):
        raise ValueError("unsupported board")
    return tuple(Piece(id=v.upper(), orientation=int(v.islower())) for v in values)


def proposal(
    case: str, target: list[str], observed: list[str], output: str
) -> Proposal:
    board = Board(
        task_id=case,
        state_id="development",
        version=1,
        kind="board",
        expected=pieces(target),
        observed=pieces(observed),
    )
    data = json.loads(output)
    actions: list[Action] = []
    if not isinstance(data, list):
        raise ValueError("action array required")
    for move in data:
        if isinstance(move, str) and (
            m := re.fullmatch(r"swap ([1-9][0-9]?) ([1-9][0-9]?)", move)
        ):
            actions.append(Swap(a=int(m[1]), b=int(m[2])))
        elif isinstance(move, str) and (m := re.fullmatch(r"flip ([1-9][0-9]?)", move)):
            actions.append(Rotate(slot=int(m[1]), delta=1))
        else:
            raise ValueError("unsupported proposal")
    return Proposal(state=board, proposal=tuple(actions))


def render(plan: Plan) -> str:
    result = []
    for action in plan:
        if isinstance(action, Swap):
            result.append(f"swap {action.a} {action.b}")
        elif isinstance(action, Rotate):
            result.append(f"flip {action.slot}")
        else:
            raise ValueError("unsupported action")
    return json.dumps(result)


def replay() -> None:
    from aegis.core.evaluation import PRIVATE, grade, minimum
    from aegis.core.experiments import schedule

    from scripts.optimize import F, checkpoint

    source = checkpoint(F)
    if not source.done or source.evaluator_version != "1.1":
        raise ValueError("complete evaluator 1.1 checkpoint required")
    scope = synthetic()
    cases = []
    elapsed = []
    raw = det = hybrid = detected = corrected = accepted = rejected = noop = human = 0
    protected = lost = disrupted = away = raw_count = selected_count = 0
    for t, r in zip(schedule(F), source.rows, strict=True):
        human += int(t.evaluation_method == "human")
        if t.evaluation_method != "board":
            continue
        if not (
            t.expected_state
            and t.observed_state
            and r.answer
            and r.execution == "completed"
            and r.score
            and r.score.structural
        ):
            raise ValueError("incompatible board record")
        request = proposal(
            t.case_id, t.expected_state, t.observed_state, r.answer.output
        )
        start = perf_counter_ns()
        result = assess(request, scope, Event())
        elapsed.append(perf_counter_ns() - start)
        original = result.original
        candidate = result.deterministic
        assert original and isinstance(original.predicted, Board)
        correct = r.correct
        recommendation = result.recommendation
        keep = result.source == "verified_proposal"
        passed = (
            recommendation is not None
            and grade(t, render(recommendation)).semantic is True
        )
        raw += correct
        det += bool(
            candidate
            and candidate.eligible
            and grade(t, render(candidate.actions)).semantic
        )
        hybrid += passed
        detected += not correct and not keep
        corrected += not correct and passed
        accepted += not correct and keep
        rejected += correct and not keep
        noop += passed and recommendation == ()
        protected += len(result.initial.correct)
        disrupted += len(original.disturbed)
        chosen = original if keep else candidate
        if chosen and recommendation is not None:
            lost += len(chosen.disturbed)
            selected_count += len(recommendation)
        raw_count += len(original.actions)
        # Every legal two-orientation swap/flip changes minimum distance by exactly one.
        after = [
            p.id.lower() if p.orientation else p.id
            for p in original.predicted.observed
            if p and p.id
        ]
        away += (
            original.applied
            + minimum(after, t.expected_state)
            - minimum(t.observed_state, t.expected_state)
        ) // 2
        cases.append(
            dict(
                case=t.case_id,
                raw_output=r.answer.output,
                report=result.model_dump(mode="json"),
                elapsed_ns=elapsed[-1],
                raw_correct=correct,
                hybrid_correct=passed,
            )
        )
    summary = dict(
        profile="G1",
        source=str(source.id),
        dataset=source.dataset_hash,
        evaluator=source.evaluator_version,
        total=source.total,
        eligible=len(cases),
        unsupported=source.total - len(cases),
        human_review=human,
        original_f=sum(r.correct for r in source.rows),
        raw=raw,
        deterministic=det,
        hybrid=hybrid,
        detected=detected,
        corrected=corrected,
        false_accepts=accepted,
        false_rejects=rejected,
        correct_no_action=noop,
        unresolved_supported=len(cases) - hybrid,
        initially_correct=protected,
        raw_disturbed=disrupted,
        selected_disturbed=lost,
        raw_actions=raw_count,
        selected_actions=selected_count,
        raw_distance_increasing=away,
        median_us=median(elapsed) / 1000,
        max_us=max(elapsed) / 1000,
        total_us=sum(elapsed) / 1000,
    )
    folder = PRIVATE / "hybrid-v1"
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / f"{uuid4()}.json"
    with path.open("x") as f:
        json.dump(dict(summary=summary, cases=cases), f)
    (folder / "current").write_text(path.name)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    if sys.argv[1] == "recovery-demo":
        example = proposal("demo", list("ABCDEF"), list("ADCBEF"), '["swap 1 3"]')
        print(assess(example, synthetic(), Event()).model_dump_json(indent=2))
    elif sys.argv[1] == "benchmark-hybrid-report":
        from aegis.core.evaluation import PRIVATE

        folder = PRIVATE / "hybrid-v1"
        name = (folder / "current").read_text()
        if not re.fullmatch("[a-f0-9-]{36}[.]json", name):
            raise ValueError("invalid report")
        print(json.dumps(json.loads((folder / name).read_text())["summary"], indent=2))
    elif sys.argv[1] == "benchmark-hybrid":
        replay()
