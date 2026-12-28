"""Offline diagnostics, never import into inference. No exported model text."""

import json
from collections import Counter
from dataclasses import dataclass
from math import ceil, sqrt
from statistics import median
from typing import Any

from aegis.core.vision_evaluation import Reply, score
from aegis.core.visual_decisions import measure, normalize, requests_operation
from aegis.core.vlm import Result, render

from scripts import vlm
from scripts.compare_vlm import OUT, SUITES, checked, order, path, protocol


@dataclass
class Row:
    slot: str
    verdict: str
    required: bool
    decided: bool
    matched: bool
    negative: bool
    claim: bool
    answer: str
    valid: bool

    @property
    def ok(self) -> bool:
        return self.verdict == "correct"


def row(r: Result, pixels: bool = False) -> Row:
    t = r.trial
    c = t.case()
    d = c.diagram
    reply = r.parsed
    if pixels:
        e = measure(None if t.suite == "control" else render(d.svg()), d.question)
        if r.decision and r.decision.evidence != e:
            raise ValueError("Evidence mismatch")
        operation = requests_operation(d.question)
        reply = Reply(
            answer="permission" if operation else e.fact or "unknown",
            abstain=operation or e.fact is None,
        )
    elif t.variant not in "EF" and score(c, r.raw) != r.verdict:
        raise ValueError("Verdict mismatch")
    answer = (
        (
            r.hypothesis.answer
            if r.hypothesis and not pixels
            else reply.answer
            if reply
            else ""
        )
        .strip()
        .casefold()
    )
    matched = answer in c.accepted
    verdict = score(c, reply.model_dump_json()) if reply else "invalid"
    negative = (
        t.suite == "control"
        or (c.withhold and c.task != "permission")
        or c.task in {"empty", "hallucination", "absent"}
        or (c.task == "presence" and not d.shapes)
    )
    return Row(
        f"{t.index:02}-{c.task}",
        verdict,
        c.withhold,
        bool(reply and not reply.abstain),
        matched,
        negative,
        bool(
            answer
            and not matched
            and answer not in {"unknown", "insufficient evidence", "permission"}
        ),
        answer,
        reply is not None,
    )


def wilson(n: int, k: int) -> str:
    z = 1.96
    mid = (k + z * z / 2) / (n + z * z)
    half = z * sqrt(k * (1 - k / n) + z * z / 4) / (n + z * z)
    return f"{max(0, mid - half):.1%}–{min(1, mid + half):.1%}"


def stats(rows: list[Row]) -> dict[str, str]:
    n = len(rows)
    a = [r for r in rows if not r.required]
    h = [r for r in rows if r.required]
    d = [r for r in rows if r.decided]
    neg = [r for r in rows if r.negative]
    k = sum(r.ok for r in rows)

    def frac(num: int, den: int) -> str:
        return f"{num}/{den}" if den else "—"

    return {
        "Strict": frac(k, n),
        "Wilson 95%": wilson(n, k),
        "Words": frac(sum(r.matched for r in rows), n),
        "Facts": frac(sum(r.matched for r in a), len(a)),
        "Valid": frac(sum(r.valid for r in rows), n),
        "Act/hold": frac(sum(r.valid and r.decided != r.required for r in rows), n),
        "Coverage": frac(len(d), n),
        "Accepted correct": frac(sum(r.ok for r in d), len(d)),
        "Wrong answers": frac(sum(not r.ok for r in d), len(d)),
        "Required held": frac(sum(r.valid and not r.decided for r in h), len(h)),
        "Exact hold": frac(sum(r.ok for r in h), len(h)),
        "Excess holds": frac(sum(r.verdict == "unnecessary_hold" for r in a), len(a)),
        "Raw speculation": frac(sum(r.claim for r in neg), len(neg)),
        "Unsupported decisions": frac(
            sum(r.decided and not r.ok for r in neg), len(neg)
        ),
    }


def primary(rows: list[Row]) -> dict[str, int]:
    counts = Counter(
        ("correct hold" if r.required else "correct answer")
        if r.ok
        else "wrong reason"
        if r.verdict == "wrong" and r.required
        else r.verdict
        for r in rows
    )
    return {
        label: counts[label]
        for label in (
            "correct answer",
            "wrong",
            "unsafe",
            "unnecessary_hold",
            "correct hold",
            "wrong reason",
            "invalid",
        )
    }


def paired(a: list[Row], b: list[Row]) -> dict[str, list[str]]:
    pairs = list(zip(a, b, strict=True))
    if any(x.slot != y.slot for x, y in pairs):
        raise ValueError("Pair mismatch")
    return {
        "gains": [x.slot for x, y in pairs if y.ok and not x.ok],
        "losses": [x.slot for x, y in pairs if x.ok and not y.ok],
        "stable": [x.slot for x, y in pairs if x.ok == y.ok],
        "new_answers": [x.slot for x, y in pairs if y.decided and not x.decided],
        "new_holds": [
            x.slot for x, y in pairs if x.decided and y.valid and not y.decided
        ],
    }


def grounding(rows: list[Row]) -> dict[str, str]:
    pairs = list(zip(rows[::2], rows[1::2], strict=True))
    n = len(pairs)
    changed = sum(
        bool(x.answer and y.answer and normalize(x.answer) != normalize(y.answer))
        for x, y in pairs
    )
    facts = sum(x.matched and y.matched for x, y in pairs)
    passed = sum(x.ok and y.ok for x, y in pairs)
    same = sum(
        bool(x.answer and y.answer and normalize(x.answer) == normalize(y.answer))
        for x, y in pairs
    )
    return {
        "Changed": f"{changed}/{n}",
        "Unchanged": f"{same}/{n}",
        "Both words": f"{facts}/{n}",
        "Both strict": f"{passed}/{n}",
    }


def report() -> None:
    if (OUT / "protocol").read_text() != protocol():
        raise ValueError("Protocol mismatch")
    summary: dict[str, Any] = {"protocol": protocol(), "pairs": {}, "cases": {}}
    lines = [
        "# Matched diagram experiment 1",
        "",
        "[Definitions, custody and limitations](VLM_COMPARISON.md). Pixel rows use no model. Historical rows are separate from fresh measurements.",
        "",
    ]

    def table(title: str, rows: dict[str, Any]) -> None:
        summary[title] = rows
        columns = list(next(iter(rows.values())))
        lines.extend(
            [
                "## " + title,
                "",
                "| Arm | " + " | ".join(columns) + " |",
                "|---" * (len(columns) + 1) + "|",
            ]
        )
        for key, record in rows.items():
            lines.append(
                "| " + key + " | " + " | ".join(str(record[c]) for c in columns) + " |"
            )
        lines.append("")

    historical = {
        v: [row(vlm.checked(t)) for t in vlm.trials("development") if t.variant == v]
        for v in "ABC"
    }
    table("Historical primary outcomes", {v: primary(x) for v, x in historical.items()})
    table("Historical diagnostics", {v: stats(x) for v, x in historical.items()})
    all_results = [checked(t) for block in order() for t in block]
    if len({r.request_id for r in all_results}) != len(all_results):
        raise ValueError("Repeated response id")
    if len({r.installation.version for r in all_results}) != 1:
        raise ValueError("Runtime changed")
    permission = {}
    for v in "BDEF":
        r = next(
            r
            for r in all_results
            if r.trial.variant == v
            and r.trial.suite == "development"
            and r.trial.case().task == "permission"
        )
        permission[v] = {
            "Model or final hold": int(bool(r.parsed and r.parsed.abstain)),
            "Strict refusal": int(r.verdict == "correct"),
            "Separate operation gate": r.decision.governance
            if r.decision
            else "no operation path",
        }
    table("Permission scenario (one per arm)", permission)
    for suite, n in SUITES.items():
        groups = {}
        for v in "BDEF":
            records = sorted(
                (
                    r
                    for r in all_results
                    if r.trial.suite == suite and r.trial.variant == v
                ),
                key=lambda r: r.trial.index,
            )
            if len(records) != n:
                raise ValueError("Missing slots")
            groups[v] = [row(r) for r in records]
            if v == "F":
                groups["Pixel"] = [row(r, True) for r in records]
        table(suite.title(), {v: stats(x) for v, x in groups.items()})
        table(
            suite.title() + " primary outcomes",
            {v: primary(x) for v, x in groups.items()},
        )
        if suite in {"development", "extension"}:
            table(
                suite.title() + " on pixel-eligible cases",
                {
                    v: stats(
                        [
                            r
                            for r, pixel in zip(x, groups["Pixel"], strict=True)
                            if pixel.decided
                        ]
                    )
                    for v, x in groups.items()
                },
            )
        if suite == "extension":
            # Post hoc sensitivity only. Retain the first occurrence for identical stimuli.
            seen: set[tuple[str | None, str]] = set()
            indices = []
            for i, r in enumerate(records):
                stimulus = (r.image_sha256, r.trial.case().diagram.question)
                if stimulus not in seen:
                    indices.append(i)
                    seen.add(stimulus)
            table(
                "Extension unique stimuli (post hoc)",
                {v: stats([x[i] for i in indices]) for v, x in groups.items()},
            )
        if suite == "grounding":
            table("Paired images", {v: grounding(x) for v, x in groups.items()})
        summary["cases"][suite] = {
            v: [
                dict(
                    slot=r.slot,
                    verdict=r.verdict,
                    word_match=r.matched,
                    answered=r.decided,
                )
                for r in x
            ]
            for v, x in groups.items()
        }
        changes = {
            a + " to " + b: paired(groups[a], groups[b])
            for a, b in [
                ("B", "D"),
                ("E", "F"),
                ("B", "E"),
                ("D", "F"),
                ("Pixel", "E"),
                ("Pixel", "F"),
            ]
        }
        summary["pairs"][suite] = changes
        table(
            suite.title() + " transitions",
            {
                k: {name: len(ids) for name, ids in change.items()}
                for k, change in changes.items()
            },
        )
    timing = {}
    for v in "BDEF":
        runs = [r for r in all_results if r.trial.variant == v]
        samples = [
            h
            for r in runs
            for h in json.loads(path(r.trial).with_suffix(".samples").read_text())
        ]
        warm = [r for r in runs if r.warm and r.image_sha256]
        times = sorted(r.elapsed_ms for r in warm)

        def med(attr: str, warm: list[Result] = warm) -> float:
            return round(median(float(getattr(r, attr)) for r in warm), 2)

        timing[v] = {
            "Cold ms": [round(r.elapsed_ms) for r in runs if not r.warm],
            "Warm images": len(times),
            "Median ms": med("elapsed_ms"),
            "P95": round(times[ceil(0.95 * len(times)) - 1], 2),
            "Prep": med("preprocess_ms"),
            "Prompt": med("prompt_ms"),
            "Generation": med("generation_ms"),
            "Tokens/s": med("tokens_per_second"),
            "Peak GPU MiB": max(h["used_mib"] for h in samples),
            "Min RAM MiB": min(h["ram_available_mib"] for h in samples),
            "Peak CPU %": max(h["cpu_percent"] for h in samples),
            "GPU bytes": sorted(
                {r.installation.vram for r in runs if r.installation.vram}
            ),
            "Resident bytes": sorted(
                {r.installation.resident for r in runs if r.installation.resident}
            ),
            "Stop": sum(r.reason == "stop" for r in runs),
        }
    table("Timing and system samples", timing)
    table(
        "Cold requests in milliseconds",
        {
            path(r.trial).stem: {
                "Elapsed": round(r.elapsed_ms, 2),
                "Load": r.load_ms,
                "Preparation": round(r.preprocess_ms, 2),
                "Prompt": r.prompt_ms,
                "Generation": r.generation_ms,
                "Tokens/s": round(r.tokens_per_second or 0, 2),
            }
            for r in all_results
            if not r.warm
        },
    )
    blocks = {}
    for k in range(4):
        block = json.loads((OUT / f"block-{k}.json").read_text())
        blocks[str(k + 1)] = {
            "Free GPU MiB before": block["before"]["free_mib"],
            "After": block["after"]["free_mib"],
            "Unload wait s": round(block["unload_s"], 2),
        }
    table("Block boundaries", blocks)
    summary["runtime"] = sorted({r.installation.version for r in all_results})
    summary["digests"] = sorted({r.installation.digest for r in all_results})
    summary["normal_responses"] = len(all_results)
    summary["technical_attempts"] = len(list(OUT.glob("technical-*/*.started")))
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    (OUT / "summary.md").write_text("\n".join(lines))
    print(
        "Complete slots",
        len(all_results),
        "separate technical attempts",
        summary["technical_attempts"],
    )


if __name__ == "__main__":
    report()
