"""Explicit paired research series. No held-out or user-supplied prompts."""

import sys
from uuid import UUID

from aegis.config import Settings
from aegis.core.evaluation import PRIVATE, Task, grade, load, render
from aegis.core.experiments import (
    LIMITS,
    Experiment,
    Options,
    fingerprint,
    read,
    rescore,
    save,
    schedule,
)
from aegis.core.inference import LARGE, PINS
from pydantic import Field

from scripts.evaluate import execute

ROOT = PRIVATE / "optimization-v1"
A = UUID("4a63a4c3-ba60-452f-a443-80b31b764ca3")


E = Options(profile="E1", limit=512)
F = Options(profile="F1", limit=512, model=LARGE)
SMOKE = 23


class ResearchSettings(Settings):
    ai_max_output_tokens: int = Field(default=512, ge=1, le=512)


def wrong(t: Task) -> str:
    ref = t.expected_answer
    if isinstance(ref, dict):
        return render({**ref, "count": int(ref["count"]) + 1})
    if isinstance(ref, list):
        if t.evaluation_method == "board":
            return render([*ref, "flip 1"])
        return render(ref[:-1] if ref else ["extra"])
    if t.evaluation_method == "exact":
        return "ALLOW" if ref != "ALLOW" else "DENY"
    if t.evaluation_method == "choice":
        return "A" if ref != "A" else "B"
    return "abstain" if ref != "abstain" else "X"


def audit() -> None:
    verify_pair()
    count = 0
    for t in load():
        if t.evaluation_method == "human":
            continue
        answers = [render(t.expected_answer), *map(render, t.accepted_alternatives)]
        if t.evaluation_method == "set" and isinstance(t.expected_answer, list):
            answers.append(render(t.expected_answer[::-1]))
        bad = grade(t, wrong(t))
        if (
            not all(grade(t, a).semantic for a in answers)
            or bad.semantic is not False
            or grade(t, "").structural
        ):
            raise ValueError(t.case_id)
        count += 1
    print(count, "objective development references and counterexamples verified")
    for profile, limit in LIMITS.items():
        o = Options(profile=profile, limit=limit)
        prompts = [o.prompt(t) for t in schedule(o)]
        size = max(len(p.text.encode()) for p in prompts)
        if size > 512 or size + limit + 128 > 2048:
            raise ValueError("context")
        print(
            profile,
            size,
            "max bytes",
            sum(bool(p.output_schema()) for p in prompts),
            "constrained",
        )


def baseline_id() -> UUID:
    marker = ROOT / "baseline-id"
    if marker.exists():
        return UUID(marker.read_text())
    if (PRIVATE / "baseline" / f"{A}.json").exists():
        return A
    local = PRIVATE / "cli" / "current"
    if not local.exists():
        raise SystemExit("First record and export a local default development baseline")
    return UUID(local.read_text())


def checkpoint(o: Options) -> Experiment:
    path = ROOT / str(o.profile)
    e = (
        read(path, UUID((path / "current").read_text()))
        if o.profile
        else read(PRIVATE / "baseline", baseline_id())
    )
    if (
        e.options != o
        or e.dataset_hash != fingerprint(o)
        or e.digest != PINS[o.model]
        or e.total != 90
        or e.prompt_version != ("1.1" if o.profile in ("E1", "F1") else "1.0")
        or (e.context, e.timeout, e.keep_alive, e.temperature) != (2048, 90, 60, 0)
        or (
            e.runtime != "0.40.25"
            and (e.runtime is not None or any(r.answer for r in e.rows))
        )
    ):
        raise ValueError("incompatible run")
    return rescore(e)


def verify_pair() -> None:
    tasks = schedule(E)
    if tasks != schedule(F):
        raise ValueError("case order drift")
    for t in tasks:
        a, b = E.prompt(t), F.prompt(t)
        if (
            a.model_dump(exclude={"model"}) != b.model_dump(exclude={"model"})
            or a.output_schema() != b.output_schema()
            or len(b.text.encode()) + 512 + 128 > 2048
        ):
            raise ValueError("protocol drift")


def candidate(smoke: bool) -> None:
    import fcntl

    verify_pair()
    if not checkpoint(E).done:
        raise SystemExit("Complete E1 before F1")
    path = ROOT / "F1"
    path.mkdir(mode=0o700, exist_ok=True)
    with (ROOT / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        saved = checkpoint(F) if (path / "current").exists() else None
        if not smoke and (not saved or len(saved.rows) < SMOKE):
            raise SystemExit("Review benchmark-model-smoke before continuing")
        if not saved or not saved.done:
            config = ResearchSettings(
                ai_max_output_tokens=512,
                ai_context_length=2048,
                ai_model_keep_alive=60,
                ai_request_timeout=90,
                ai_max_concurrent_requests=1,
            )
            execute(F, smoke, False, path, config, SMOKE)
        e = checkpoint(F)
        if e.done and not (PRIVATE / "baseline" / f"{e.id}.json").exists():
            save(PRIVATE / "baseline", e)


def report() -> None:
    from aegis.core.analysis import compare
    from aegis.core.reports import export

    baseline = checkpoint(Options())
    runs = [
        baseline,
        *(checkpoint(Options(profile=k, limit=v)) for k, v in LIMITS.items()),
    ]
    if not all(e.done for e in runs):
        raise SystemExit("Comparison needs all five completed runs")
    previous = baseline
    for current in runs[1:]:
        profile = current.options.profile
        for other in {previous.id: previous, baseline.id: baseline}.values():
            stats = compare(other, current)
            print(
                other.options.profile or "A",
                profile,
                *(stats[k] for k in ("improved", "regressed", "unchanged")),
            )
            for ext in ("json", "csv", "md"):
                (
                    ROOT / f"{profile}-vs-{other.options.profile or 'A'}.{ext}"
                ).write_text(export(current, ext, other))
        previous = current
    if (ROOT / "F1" / "current").exists():
        from aegis.core.reports import paired_export

        verify_pair()
        f = checkpoint(F)
        if not f.done:
            raise SystemExit("F1 incomplete")
        for ext in ("json", "csv", "md"):
            (ROOT / f"F1-vs-E1.{ext}").write_text(paired_export(previous, f, ext))
        stats = compare(previous, f)
        print("E1 F1", *(stats[k] for k in ("improved", "regressed", "unchanged")))


def series(smoke: bool) -> None:
    import fcntl

    audit()
    baseline = checkpoint(Options())
    if not baseline.done:
        raise ValueError("baseline")
    ROOT.mkdir(mode=0o700, exist_ok=True)
    with (ROOT / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        marker = ROOT / "baseline-id"
        if not marker.exists():
            marker.write_text(str(baseline.id))
        for profile, limit in LIMITS.items():
            o = Options(profile=profile, limit=limit)
            path = ROOT / profile
            path.mkdir(mode=0o700, exist_ok=True)
            saved = checkpoint(o) if (path / "current").exists() else None
            if not smoke and (not saved or len(saved.rows) < 3):
                raise SystemExit("Run experiment smoke first")
            if saved and saved.done:
                if not (PRIVATE / "baseline" / f"{saved.id}.json").exists():
                    save(PRIVATE / "baseline", saved)
                continue
            config = ResearchSettings(
                ai_max_output_tokens=limit,
                ai_context_length=2048,
                ai_model_keep_alive=60,
                ai_request_timeout=90,
            )
            execute(o, smoke, False, path, config)
            e = checkpoint(o)
            if e.done:
                save(PRIVATE / "baseline", e)


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["model-smoke"]:
            candidate(True)
        case ["model"]:
            candidate(False)
        case ["compare"]:
            report()
        case ["audit"]:
            audit()
        case ["experiment-smoke"]:
            series(True)
        case ["experiments"]:
            series(False)
        case _:
            raise SystemExit("Unknown action")
