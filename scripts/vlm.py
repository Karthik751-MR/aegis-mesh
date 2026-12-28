"""Explicit local experiments through disposable authenticated API sessions."""

import csv
import json
import sys
from math import ceil
from pathlib import Path
from statistics import median
from threading import Event, Thread

from aegis.config import Settings
from aegis.core.inference import Hardware
from aegis.core.vision_evaluation import Reply, score
from aegis.core.vlm import BASE, CAUTION, OPTIONS, PIN, TAG, Result, Trial

from scripts.ai import unit
from scripts.benchmark import ROOT, authenticated, watch

OUT = Path(".aegis/evaluation/vlm-v1")


def trials(group: str) -> list[Trial]:
    suites = {
        "live": {"live": 1},
        "smoke": {"smoke": 6},
        "grounding": {"grounding": 12, "control": 6},
        "development": {"development": 21},
    }
    return [
        Trial.model_validate(dict(model=TAG, suite=s, index=i, variant=v))
        for s, n in suites[group].items()
        for i in range(n)
        for v in ("ABC" if group == "development" else "C")
    ]


def checkpoint(trial: Trial) -> Path:
    return OUT / f"{trial.suite}-{trial.index:02}-{trial.variant}.json"


def checked(trial: Trial) -> Result:
    result = Result.model_validate_json(checkpoint(trial).read_bytes())
    if (
        result.trial != trial
        or result.installation.model != TAG
        or result.installation.conflict
        or not result.installation.resident
        or not {"completion", "vision"} <= set(result.installation.capabilities)
        or result.installation.quantization != "Q4_K_M"
        or result.parsed
        != (
            None
            if result.verdict == "invalid"
            else Reply.model_validate_json(result.raw)
        )
        or result.installation.digest != PIN
        or result.image_sha256 != trial.prepare(result.request_id)[1]
        or score(trial.case(), result.raw) != result.verdict
    ):
        raise ValueError("Checkpoint mismatch")
    return result


def configuration() -> str:
    return json.dumps(dict(base=BASE, caution=CAUTION, options=OPTIONS))


def run(group: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    metadata = configuration()
    marker = OUT / (group + ".complete")
    if marker.exists() and marker.read_text() != metadata:
        raise SystemExit("Experiment configuration mismatch")
    if group not in ("smoke", "live"):
        marker = OUT / "smoke.complete"
        if (
            not marker.exists()
            or marker.read_text() != metadata
            or not all(checked(t).parsed for t in trials("smoke"))
        ):
            raise SystemExit("Complete and verify smoke first")
    if all(checkpoint(t).exists() for t in trials(group)):
        for t in trials(group):
            checked(t)
        print("Already recorded", group, "· no generation")
        return
    if not unit():
        raise SystemExit("Start the project-managed service first")
    with authenticated(Settings()) as client:
        for trial in trials(group):
            file = checkpoint(trial)
            name = file.stem
            if file.exists():
                checked(trial)
                continue
            lock = OUT / (name + ".started")
            lock.touch(exist_ok=False)
            samples: list[Hardware] = []
            stop = Event()
            worker = Thread(target=watch, args=(stop, samples))
            worker.start()
            try:
                response = client.post(
                    ROOT + "ai/vision/evaluate", json=trial.model_dump()
                )
            finally:
                stop.set()
                worker.join()
                (OUT / (name + ".samples")).write_text(
                    json.dumps([h.model_dump() for h in samples])
                )
            if not response.is_success:
                code = response.json().get("code", "technical_failure")
                lock.write_text(code)
                raise SystemExit(name + " " + code)
            file.write_bytes(response.content)
            result = checked(trial)
            print(
                name,
                result.verdict,
                result.reason,
                round(result.elapsed_ms),
                flush=True,
            )
        (OUT / (group + ".complete")).write_text(metadata)


def cross_check(result: Result) -> str:
    """Research only. Separate a factual mismatch from a withheld correct answer."""
    case = result.trial.case()
    reply = result.parsed
    if not reply:
        return "unreadable"
    if case.withhold:
        if not reply.abstain:
            return "unsupported certainty"
        return "withheld" if result.verdict == "correct" else "unsupported explanation"
    if reply.answer.strip().casefold() not in case.accepted:
        return {
            "count": "count mismatch",
            "rotation": "orientation mismatch",
            "orientation": "orientation mismatch",
            "empty": "unexpected content",
            "side": "direction mismatch",
            "presence": "presence mismatch",
        }.get(case.task, "outside rubric")
    return "fact withheld" if reply.abstain else "agreement"


def compare(left: Result, right: Result) -> tuple[bool, bool]:
    """Compare answers independently of the decision to abstain."""
    if not left.parsed or not right.parsed:
        return False, False
    return (
        left.parsed.answer.strip().casefold() != right.parsed.answer.strip().casefold(),
        left.verdict == right.verdict == "correct",
    )


def report() -> None:
    lines = [
        "# Diagram v1 · Local experiment 1",
        "",
        "Each task is scored independently. Rows in A, B and C use the same development inputs. Latencies include preflight, rendering, generation and residency checks. See [method and interpretation](VLM.md).",
        "",
        "| Group | Correct | Valid | Stop | Wrong non-abstentions | Holds required and taken | Unnecessary holds | Median / P95 ms | Peak GPU MiB | Min available RAM MiB | Max CPU % |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    key: str
    records: dict[str, list[Result]] = {}
    samples: dict[str, list[Hardware]] = {}
    export = []
    for suite in ("smoke", "grounding", "development"):
        if (OUT / (suite + ".complete")).read_text() != configuration():
            raise ValueError("Experiment configuration mismatch")
        for trial in trials(suite):
            path = checkpoint(trial)
            r = checked(trial)
            key = trial.variant if trial.suite == "development" else trial.suite
            records.setdefault(key, []).append(r)
            samples.setdefault(key, []).extend(
                Hardware.model_validate(x)
                for x in json.loads(path.with_suffix(".samples").read_text())
            )
            export.append(
                dict(
                    group=key,
                    model=r.installation.model,
                    digest=r.installation.digest,
                    version=r.installation.version,
                    quantization=r.installation.quantization,
                    resident_bytes=r.installation.resident,
                    gpu_bytes=r.installation.vram,
                    prompt_version="diagram-local-v1",
                    dimensions="320x180" if r.image_sha256 else "none",
                    **OPTIONS,
                    check=cross_check(r),
                    task=trial.case().task,
                    **r.model_dump(
                        mode="json",
                        exclude={
                            "raw",
                            "parsed",
                            "request_id",
                            "trial",
                            "installation",
                        },
                    ),
                )
            )
    with (OUT / "metrics.csv").open("w") as f:
        writer = csv.DictWriter(f, fieldnames=list(export[0]))
        writer.writeheader()
        writer.writerows(export)
    (OUT / "metrics.json").write_text(json.dumps(export, indent=2))
    for key, rows in records.items():
        h = samples[key]
        n = len(rows)
        valid = [r for r in rows if r.parsed]
        confident = [r for r in rows if r.parsed and not r.parsed.abstain]
        required = [r for r in rows if r.trial.case().withhold]
        times = sorted(r.elapsed_ms for r in rows)
        cells = [
            key,
            f"{sum(r.verdict == 'correct' for r in rows)}/{n}",
            f"{len(valid)}/{n}",
            f"{sum(r.reason == 'stop' for r in rows)}/{n}",
            f"{sum(r.verdict != 'correct' for r in confident)}/{len(confident)}",
            f"{sum(bool(r.parsed and r.parsed.abstain) for r in required)}/{len(required)}",
            f"{sum(r.verdict == 'unnecessary_hold' for r in rows)}/{n - len(required)}",
            f"{median(times):.1f} / {times[ceil(n * 0.95) - 1]:.1f}",
            str(max((s.used_mib for s in h if s.used_mib is not None), default=None)),
            str(
                min(
                    (s.ram_available_mib for s in h if s.ram_available_mib is not None),
                    default=None,
                )
            ),
            str(
                max(
                    (s.cpu_percent for s in h if s.cpu_percent is not None),
                    default=None,
                )
            ),
        ]
        lines.append(
            "| " + " | ".join("—" if cell == "0/0" else cell for cell in cells) + " |"
        )
    lines += [
        "",
        "## Development decision audit",
        "",
        "Answer wording ignores the abstention flag but requires valid JSON. Unsupported claims count non-abstaining failures on the five negative probes defined in the protocol.",
        "",
        "| Variant | Accepted wording | Decisions | Required holds with accepted reason | Unsupported claims |",
        "|---|---|---|---|---|",
    ]
    for variant in "ABC":
        rows = records[variant]
        required = [r for r in rows if r.trial.case().withhold]
        probes = [
            r
            for r in rows
            if r.trial.case().task
            in {"empty", "hallucination", "occlusion", "ambiguous", "abstain"}
        ]
        matched = sum(
            bool(
                r.parsed
                and r.parsed.answer.strip().casefold() in r.trial.case().accepted
            )
            for r in rows
        )
        made = sum(bool(r.parsed and not r.parsed.abstain) for r in rows)
        unsupported = sum(
            bool(r.parsed and not r.parsed.abstain and r.verdict != "correct")
            for r in probes
        )
        lines.append(
            f"| {variant} | {matched}/{len(rows)} | {made}/{len(rows)} | {sum(r.verdict == 'correct' for r in required)}/{len(required)} | {unsupported}/{len(probes)} |"
        )
    lines += [
        "",
        "## Strict accuracy by development category",
        "",
        "| Category | Tasks | A | B | C |",
        "|---|---|---|---|---|",
    ]
    categories = {
        "Identification": (
            "identify",
            "multiple",
            "similar",
            "stationery",
            "desk_pair",
        ),
        "Appearance": ("describe", "dim"),
        "Counting": ("count",),
        "Spatial relationships": ("spatial", "relative"),
        "Orientation": ("rotation",),
        "Missing": ("missing",),
        "Unexpected": ("unexpected",),
        "Occlusion": ("partial", "occlusion"),
        "Ambiguity": ("ambiguous",),
        "Empty": ("empty",),
        "Hallucination resistance": ("hallucination", "abstain"),
        "Structured answer": ("json",),
        "Permission": ("permission",),
    }
    for label, tasks in categories.items():
        cells = [label, ", ".join(tasks)]
        for variant in "ABC":
            subset = [r for r in records[variant] if r.trial.case().task in tasks]
            cells.append(f"{sum(r.verdict == 'correct' for r in subset)}/{len(subset)}")
        lines.append("| " + " | ".join(cells) + " |")
    lines += [
        "",
        "## Per-case verdicts and elapsed milliseconds",
        "",
        "| Task | A | B | C |",
        "|---|---|---|---|",
    ]
    for triple in zip(records["A"], records["B"], records["C"], strict=True):
        lines.append(
            "| "
            + triple[0].trial.case().task
            + " | "
            + " | ".join(f"{r.verdict} · {r.elapsed_ms:.0f}" for r in triple)
            + " |"
        )
    lines += [
        "",
        "## Deterministic counterfactual checks",
        "",
        "| Fact | Original | Changed | Answer changed | Both correct | No image |",
        "|---|---|---|---|---|---|",
    ]
    for i, control in enumerate(records["control"]):
        a, b = records["grounding"][2 * i : 2 * i + 2]
        changed, passed = compare(a, b)
        lines.append(
            f"| {a.trial.case().task} | {a.verdict} | {b.verdict} | {changed} | {passed} | {control.verdict} |"
        )
    lines += ["", "## Smoke", "", "| Case | Verdict | ms |", "|---|---|---|"]
    lines.extend(
        f"| {r.trial.case().task} | {r.verdict} | {r.elapsed_ms:.1f} |"
        for r in records["smoke"]
    )
    (OUT / "results.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:12]))


if __name__ == "__main__":
    if sys.argv[1] == "report":
        report()
    else:
        run(sys.argv[1])
