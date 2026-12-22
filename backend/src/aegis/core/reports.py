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
    if run.options.profile == "F1":
        reproduce = "make benchmark-model-smoke followed by make benchmark-model"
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


def paired_export(previous: Experiment, current: Experiment, format: str) -> str:
    """Publish numeric development evidence without raw text or local IDs."""
    paired = compare(previous, current)
    if not previous.rows:
        raise ValueError("empty comparison")

    def aggregate(run: Experiment) -> dict[str, object]:
        stats = metrics(run)
        detail = analysis(run)
        detail.pop("diagnoses")
        return dict(
            model=run.options.model,
            digest=run.digest,
            profile=run.options.profile,
            prompt_version=run.prompt_version,
            context=run.context,
            limit=run.options.limit,
            temperature=run.temperature,
            seed=run.options.seed,
            dataset_hash=run.dataset_hash,
            runtime=run.runtime,
            evaluator=run.evaluator_version,
            metrics=stats,
            analysis=detail,
            peak_ram_mib=run.peak_ram_mib,
            peak_vram_mib=run.hardware.used_mib if run.hardware else None,
            peak_gpu_percent=run.hardware.gpu_percent if run.hardware else None,
        )

    pairs = [
        dict(
            case_id=a.case_id,
            category=a.category,
            difficulty=a.difficulty,
            previous=a.score.outcome
            if a.score and a.execution == "completed"
            else a.execution,
            current=b.score.outcome
            if b.score and b.execution == "completed"
            else b.execution,
            change="improved"
            if b.correct and not a.correct
            else "regressed"
            if a.correct and not b.correct
            else "retained"
            if b.correct
            else "uncredited",
        )
        for a, b in zip(previous.rows, current.rows, strict=True)
    ]
    if format == "json":
        return (
            json.dumps(
                dict(
                    changes={
                        key: paired[key]
                        for key in (
                            "improved",
                            "regressed",
                            "unchanged",
                            "retained",
                            "persistent_errors",
                        )
                    },
                    previous=aggregate(previous),
                    current=aggregate(current),
                    cases=pairs,
                ),
                indent=2,
            )
            + "\n"
        )
    if format == "csv":
        stream = io.StringIO()
        writer = csv.DictWriter(stream, fieldnames=list(pairs[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(pairs)
        return stream.getvalue()
    if format != "md":
        raise ValueError("unknown format")
    lines = [
        "# Paired development outcomes",
        "",
        LIMITS,
        "",
        f"| Case | {previous.options.model} | {current.options.model} | Change |",
        "|---|---|---|---|",
    ]
    lines.extend(
        "| {case_id} | {previous} | {current} | {change} |".format(**p) for p in pairs
    )
    return "\n".join(lines) + "\n"
