"""Local synthetic result exports. Model text is never interpolated into Markdown."""

import csv
import io
import json

from .analysis import analysis, compare
from .experiments import Experiment, metrics

LIMITS = "Internal synthetic evaluation. Strict formats, single-host timings, no independent validation. Review items receive no automatic credit."


def export(run: Experiment, format: str, previous: Experiment | None = None) -> str:
    options = run.options.model_dump(exclude_none=True)
    reproduce = (
        "PYTHONPATH=backend/src .venv/bin/python -m scripts.evaluate baseline --new "
        + " ".join(f"--{k} {v}" for k, v in options.items())
    )
    if run.options.profile:
        reproduce = (
            "make benchmark-experiment-smoke followed by make benchmark-experiments"
        )
    metadata = run.model_dump(mode="json", exclude={"rows"})
    summary = metrics(run)
    failures = [
        {
            "id": r.case_id,
            "execution": r.execution,
            "grade": r.score.outcome if r.score else None,
            "reference_reason": r.explanation,
        }
        for r in run.rows
        if not r.correct
    ]
    sections = dict(
        configuration=metadata,
        metrics=summary,
        analysis=analysis(run),
        failures=failures,
        limitations=LIMITS,
        reproduce=reproduce,
    )
    if previous:
        sections["comparison"] = compare(previous, run)
    if format == "json":
        return json.dumps(
            {**sections, "cases": [r.model_dump(mode="json") for r in run.rows]},
            indent=2,
        )
    if format == "csv":
        stream = io.StringIO()
        writer = csv.writer(stream)
        writer.writerow(["section", "case_id", "json"])
        for key, value in sections.items():
            if key != "failures":
                writer.writerow([key, "", json.dumps(value)])
        for r in run.rows:
            writer.writerow(["case", r.case_id, r.model_dump_json()])
        return stream.getvalue()
    if format != "md":
        raise ValueError("unknown format")
    return (
        "# Aegis Benchmark v1\n\n"
        + LIMITS
        + "\n\n"
        + "\n\n".join(
            f"## {key.title()}\n\n```json\n{json.dumps(value, indent=2)}\n```"
            for key, value in sections.items()
            if key != "limitations"
        )
        + "\n"
    )
