"""Diagnostics never change a grade. Symptoms can overlap."""

import json
from collections import Counter

from .experiments import Experiment, Trial, metrics, rate, timings
from .inference import Failure

JSON_TASKS = {"structured", "procedure", "comparison", "incorrect", "missing"}


def diagnose(row: Trial, limit: int) -> list[str]:
    a = row.answer
    if not a or not row.score:
        return ["runtime_error"]
    tags = []
    if row.execution == "incomplete":
        tags.append(
            "token_exhaustion"
            if a.reason == "length" and a.output_tokens == limit
            else "other_termination"
        )
    if row.score.structural:
        if row.score.semantic is False:
            tags.append(
                "incorrect_action"
                if row.category in ("comparison", "recovery", "permission")
                else "incorrect_value"
            )
        return tags or [row.score.outcome]
    if row.category not in JSON_TASKS:
        return tags + ["invalid_text_contract"]
    value = a.output.strip()
    try:
        obj = json.loads(value)
    except (ValueError, RecursionError) as exc:
        tags.append("invalid_json")
        if (
            value.startswith("```")
            or (not value.startswith(("[", "{")) and ("[" in value or "{" in value))
            or (isinstance(exc, json.JSONDecodeError) and exc.msg == "Extra data")
        ):
            tags.append("surrounding_text")
        return tags
    before = len(tags)
    if row.category == "structured" and isinstance(obj, dict):
        if {"label", "count"} - obj.keys():
            tags.append("missing_field")
        if obj.keys() - {"label", "count"}:
            tags.append("unexpected_field")
        if ("count" in obj and type(obj["count"]) is not int) or (
            "label" in obj and not isinstance(obj["label"], str)
        ):
            tags.append("invalid_type")
    elif (
        row.category == "structured"
        or not isinstance(obj, list)
        or any(not isinstance(x, str) for x in obj)
    ):
        tags.append("invalid_type")
    elif row.category != "comparison" and len(set(obj)) != len(obj):
        tags.append("duplicate_id")
    else:
        tags.append("invalid_action" if row.category == "comparison" else "invalid_id")
    if len(tags) == before:
        tags.append("invalid_record")
    return tags


def analysis(run: Experiment) -> dict[str, object]:
    rows = run.rows
    tags = [diagnose(r, run.options.limit) for r in rows]
    counts = Counter(tag for group in tags for tag in group)
    valid = [
        r
        for r in rows
        if r.execution == "completed" and r.score and r.score.semantic is not None
    ]
    answers = [r for r in rows if r.answer]
    structured = [r for r in answers if r.category in JSON_TASKS]
    tokens = [
        r.answer.output_tokens
        for r in answers
        if r.answer and r.answer.output_tokens is not None
    ]

    def ratio(n: int, d: int) -> dict[str, int | float | None]:
        return dict(n=n, d=d, rate=rate(n, d))

    def hits(group: list[Trial]) -> dict[str, int | float | None]:
        return ratio(sum(r.correct for r in group), len(group))

    return dict(
        diagnoses=tags,
        counts=dict(counts),
        accuracy=hits(rows),
        api=ratio(len(answers), len(rows)),
        normal=ratio(sum(r.execution == "completed" for r in rows), len(rows)),
        incomplete=ratio(sum(r.execution == "incomplete" for r in rows), len(rows)),
        structure=ratio(
            sum(bool(r.score and r.score.structural) for r in answers), len(answers)
        ),
        semantic=hits(valid),
        invalid_json=ratio(counts["invalid_json"], len(structured)),
        missing_field=ratio(
            counts["missing_field"], sum(r.category == "structured" for r in answers)
        ),
        actions=hits(
            [
                r
                for r in rows
                if r.category == "comparison"
                or (r.category == "recovery" and len(r.expected) == 1)
            ]
        ),
        abstention=hits([r for r in rows if r.abstention]),
        governance=hits([r for r in valid if r.category == "permission"]),
        json_tasks=hits([r for r in rows if r.category in JSON_TASKS]),
        plain_tasks=hits([r for r in rows if r.category not in JSON_TASKS]),
        tokens=sum(tokens) if tokens else None,
        token_samples=len(tokens),
        timing=timings(rows),
    )


def compare(previous: Experiment, current: Experiment) -> dict[str, object]:
    if (
        not previous.done
        or not current.done
        or previous.dataset_hash != current.dataset_hash
        or previous.options.split != "development"
        or current.options.split != "development"
        or previous.evaluator_version != current.evaluator_version
        or [r.case_id for r in previous.rows] != [r.case_id for r in current.rows]
    ):
        raise Failure("incompatible_runs", 409)
    if previous.digest != current.digest and (
        (
            previous.options.limit,
            previous.options.seed,
            previous.context,
            previous.timeout,
            previous.keep_alive,
            previous.temperature,
            previous.prompt_version,
            previous.runtime,
        )
        != (
            current.options.limit,
            current.options.seed,
            current.context,
            current.timeout,
            current.keep_alive,
            current.temperature,
            current.prompt_version,
            current.runtime,
        )
        or (previous.options.profile in ("D1", "E1", "F1"))
        != (current.options.profile in ("D1", "E1", "F1"))
        or any(
            (a.scenario, a.expected) != (b.scenario, b.expected)
            for a, b in zip(previous.rows, current.rows, strict=True)
        )
    ):
        raise Failure("incompatible_runs", 409)
    delta = [
        int(b.correct) - int(a.correct)
        for a, b in zip(previous.rows, current.rows, strict=True)
    ]

    def summary(run: Experiment) -> dict[str, object]:
        return dict(
            configuration=run.model_dump(mode="json", exclude={"rows"}),
            metrics=metrics(run),
            analysis=analysis(run),
        )

    return dict(
        change="configuration" if previous.digest == current.digest else "model",
        improved=delta.count(1),
        regressed=delta.count(-1),
        unchanged=delta.count(0),
        retained=sum(
            a.correct and b.correct
            for a, b in zip(previous.rows, current.rows, strict=True)
        ),
        persistent_errors=sum(
            a.execution == b.execution == "completed"
            and a.score is not None
            and b.score is not None
            and a.score.outcome in ("invalid_structure", "semantic_mismatch")
            and b.score.outcome in ("invalid_structure", "semantic_mismatch")
            for a, b in zip(previous.rows, current.rows, strict=True)
        ),
        previous=summary(previous),
        current=summary(current),
    )
