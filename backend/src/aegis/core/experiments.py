"""Core's bounded, one-generation-at-a-time evaluation protocol."""

import json
import random
from collections import Counter
from datetime import UTC, datetime
from math import ceil
from pathlib import Path
from statistics import mean, median
from typing import Literal, Self
from uuid import UUID, uuid4

from pydantic import Field, model_validator

from .evaluation import COUNTS, DATA, Difficulty, Grade, Task, grade, load, render
from .inference import DIGEST, MODEL, Answer, Failure, Hardware, Prompt
from .policy import Closed


class Options(Closed):
    dataset: Literal["v1"] = "v1"
    split: Literal["development", "validation"] = "development"
    model: Literal["qwen2.5:0.5b"] = MODEL
    category: str | None = None
    difficulty: Difficulty | None = None
    trials: int = Field(default=1, strict=True, ge=1, le=5)
    seed: int = Field(default=42, strict=True, ge=0, le=2147483647)
    limit: int = Field(default=96, strict=True, ge=1, le=256)

    @model_validator(mode="after")
    def known(self) -> Self:
        if self.category is not None and self.category not in COUNTS:
            raise ValueError("unknown category")
        return self


class TrialPrompt(Prompt):
    seed: int


def schedule(options: Options) -> list[Task]:
    tasks = [
        t
        for t in load(options.split)
        if (not options.category or options.category == t.task_category)
        and (not options.difficulty or options.difficulty == t.difficulty)
    ]
    if not tasks:
        raise Failure("empty_selection", 422)
    random.Random(options.seed).shuffle(tasks)
    return tasks * options.trials


def now() -> str:
    return datetime.now(UTC).isoformat()


class Trial(Closed):
    case_id: str
    category: str
    difficulty: Difficulty
    scenario: str
    expected: str
    explanation: str
    start: Literal["cold", "warm", "unknown"]
    timestamp: str = Field(default_factory=now)
    execution: str
    latency_ms: float
    answer: Answer | None = None
    score: Grade | None = None
    abstention: bool = False

    @property
    def correct(self) -> bool:
        return (
            self.execution == "completed"
            and self.score is not None
            and self.score.semantic is True
        )


def result(
    task: Task,
    start: Literal["cold", "warm", "unknown"],
    elapsed: float,
    answer: Answer | None,
    error: str | None,
) -> Trial:
    return Trial(
        case_id=task.case_id,
        category=task.task_category,
        difficulty=task.difficulty,
        scenario=task.prompt(),
        expected=render(task.expected_answer),
        explanation=task.ground_truth_explanation,
        start=start,
        execution=error
        or ("completed" if answer and answer.reason == "stop" else "incomplete"),
        latency_ms=elapsed,
        answer=answer,
        score=grade(task, answer.output) if answer else None,
        abstention=task.expected_answer == "abstain",
    )


class Experiment(Closed):
    id: UUID = Field(default_factory=uuid4)
    options: Options
    digest: str = DIGEST
    dataset_hash: str
    prompt_version: Literal["1.0"] = "1.0"
    context: int
    keep_alive: int
    timeout: float
    temperature: int = 0
    runtime: str | None = None
    created: str = Field(default_factory=now)
    updated: str = Field(default_factory=now)
    total: int
    rows: list[Trial] = Field(default_factory=list)
    hardware: Hardware | None = None
    peak_ram_mib: int | None = None
    samples: int = 0

    @property
    def done(self) -> bool:
        return len(self.rows) == self.total


def fingerprint(options: Options) -> str:
    return str(
        json.loads((DATA / "manifest.json").read_text())[options.split]["sha256"]
    )


def save(directory: Path, run: Experiment) -> None:
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    path = directory / f"{run.id}.json"
    temp = path.with_suffix(".tmp")
    temp.write_text(run.model_dump_json())
    temp.replace(path)


def read(directory: Path, key: UUID) -> Experiment:
    try:
        return Experiment.model_validate_json((directory / f"{key}.json").read_bytes())
    except FileNotFoundError:
        raise Failure("run_missing", 404) from None


def rate(n: int, d: int) -> float | None:
    return n / d if d else None


def stats(values: list[float]) -> dict[str, float]:
    if not values:
        return {}
    return dict(
        min=min(values),
        median=median(values),
        mean=mean(values),
        p95=sorted(values)[ceil(0.95 * len(values)) - 1],
        max=max(values),
    )


def timings(rows: list[Trial]) -> dict[str, dict[str, float]]:
    return {
        "latency_ms": stats([r.latency_ms for r in rows]),
        **{
            key: stats(
                [
                    v
                    for r in rows
                    if r.answer and (v := getattr(r.answer, key)) is not None
                ]
            )
            for key in ("load_ms", "first_token_ms", "tokens_per_second")
        },
    }


def metrics(run: Experiment) -> dict[str, object]:
    rows = run.rows
    n = len(rows)
    success = [r for r in rows if r.answer]
    completed = [r for r in rows if r.execution == "completed"]
    correct = sum(r.correct for r in rows)
    scores = [
        r.score for r in completed if r.score and r.score.outcome != "human_review"
    ]
    labels = [s.labels for s in scores if s.labels]
    tp, fp, fn = (sum(label[i] for label in labels) for i in range(3))

    def fraction(items: list[bool]) -> float | None:
        return rate(sum(items), len(items))

    def breakdown(key: str) -> dict[str, dict[str, int | float | None]]:
        output = {}
        for name in sorted({getattr(r, key) for r in rows}):
            cases = [r for r in rows if getattr(r, key) == name]
            hits = sum(r.correct for r in cases)
            output[name] = dict(
                correct=hits, total=len(cases), accuracy=rate(hits, len(cases))
            )
        return output

    return dict(
        total=run.total,
        attempted=n,
        completed=len(completed),
        correct=correct,
        incorrect=len(scores) - correct,
        unscored=n - len(scores),
        pending=run.total - n,
        api_success=rate(len(success), n),
        runtime_failure=rate(n - len(success), n),
        accuracy=rate(correct, n),
        category=breakdown("category"),
        difficulty=breakdown("difficulty"),
        structural=fraction([r.score.structural for r in success if r.score]),
        semantic=fraction([s.semantic for s in scores if s.semantic is not None]),
        governance=fraction([s.governance for s in scores if s.governance is not None]),
        precision=rate(tp, tp + fp),
        recall=rate(tp, tp + fn),
        f1=rate(2 * tp, 2 * tp + fp + fn),
        abstention=fraction([r.correct for r in rows if r.abstention]),
        false_correction=fraction(
            [s.false_correction for s in scores if s.false_correction is not None]
        ),
        invalid_action=fraction(
            [s.invalid_action for s in scores if s.invalid_action is not None]
        ),
        failures=dict(
            Counter(
                r.score.outcome
                if r.execution == "completed" and r.score
                else r.execution
                for r in rows
                if not r.correct
            )
        ),
        timing={
            s: timings([r for r in rows if r.start == s])
            for s in ("cold", "warm", "unknown")
            if any(r.start == s for r in rows)
        },
    )
