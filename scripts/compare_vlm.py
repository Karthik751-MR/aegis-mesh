"""Matched development experiment 2. Each slot is attempted at most once."""

import json
import sys
from hashlib import sha256
from pathlib import Path
from threading import Event, Thread
from time import monotonic, sleep
from uuid import UUID

import httpx
from aegis.config import Settings
from aegis.core.diagram_extension import extension
from aegis.core.inference import Hardware
from aegis.core.telemetry import sample
from aegis.core.vision_evaluation import Reply, score
from aegis.core.visual_decisions import (
    decide,
    final_reply,
    measure,
    parse,
    requests_operation,
)
from aegis.core.vlm import FOUR, TAG, VISION_PINS, Result, Trial, render

from scripts.ai import ADDRESS, unit
from scripts.benchmark import ROOT, authenticated, watch

OUT = Path(".aegis/evaluation/vlm-compare-v1")
SUITES = {"development": 21, "grounding": 12, "control": 6, "extension": 60}


def audit() -> None:
    cases = extension()
    if (
        sha256(repr(cases).encode()).hexdigest()
        != "556663e16c68335fe5246e93ca2a343cdd0372e4d2a3c01d8296367adcf3e988"
    ):
        raise ValueError("Extension revision mismatch")
    for c in cases:
        good = Reply(answer=c.accepted[0], abstain=c.withhold)
        bad = good.model_copy(update={"abstain": not c.withhold})
        if (
            score(c, good.model_dump_json()) != "correct"
            or score(c, bad.model_dump_json()) == "correct"
            or score(c, "{}") != "invalid"
        ):
            raise ValueError("Extension control failed")


def order() -> list[list[Trial]]:
    keys = [(s, i) for s, n in SUITES.items() for i in range(n)]
    blocks = []
    for model, part in [(TAG, 0), (FOUR, 0), (FOUR, 1), (TAG, 1)]:
        block = []
        for j, (s, i) in enumerate(keys):
            if j % 2 != part:
                continue
            variants = "BE" if model == TAG else "DF"
            if (j // 2 + part) % 2:
                variants = variants[::-1]
            for v in variants:
                block.append(
                    Trial.model_validate(
                        dict(model=model, suite=s, index=i, variant=v, comparison=True)
                    )
                )
        blocks.append(block)
    return blocks


def path(t: Trial) -> Path:
    return OUT / f"{t.suite}-{t.index:02}-{t.variant}.json"


def protocol() -> str:
    digest = sha256()
    for block in order():
        for t in block:
            digest.update(
                json.dumps(t.prepare(UUID(int=0))[0], sort_keys=True).encode()
            )
            digest.update(t.model_dump_json().encode())
    return digest.hexdigest()


def checked(t: Trial) -> Result:
    r = Result.model_validate_json(path(t).read_bytes())
    case = t.case()
    if t.variant in "EF":
        h = parse(r.raw)
        evidence = measure(
            None if t.suite == "control" else render(case.diagram.svg()),
            case.diagram.question,
        )
        decision = decide(
            evidence,
            h,
            operation=requests_operation(case.diagram.question),
        )
        if h != r.hypothesis or decision != r.decision:
            raise ValueError("Verification mismatch")
        reply = final_reply(decision) if h else None
    else:
        reply = (
            Reply.model_validate_json(r.raw)
            if score(case, r.raw) != "invalid"
            else None
        )
    if (
        r.parsed != reply
        or r.installation.conflict
        or not r.installation.resident
        or r.installation.quantization != "Q4_K_M"
        or r.installation.size != VISION_PINS[t.model][1]
        or not {"completion", "vision"} <= set(r.installation.capabilities)
        or r.trial != t
        or r.installation.model != t.model
        or r.installation.digest != VISION_PINS[t.model][0]
        or r.image_sha256 != t.prepare(r.request_id)[1]
        or r.verdict
        != score(t.case(), r.parsed.model_dump_json() if r.parsed else "{}")
    ):
        raise ValueError("Checkpoint mismatch")
    return r


def idle(host: httpx.Client) -> float:
    start = monotonic()
    while host.get("/api/ps").raise_for_status().json()["models"]:
        if monotonic() - start > 75:
            raise SystemExit("Runner still resident. No eviction.")
        sleep(0.2)
    return monotonic() - start


def run() -> None:
    audit()
    OUT.mkdir(parents=True, exist_ok=True)
    stamp = OUT / "protocol"
    key = protocol()
    if not stamp.exists():
        stamp.write_text(key)
    if stamp.read_text() != key:
        raise SystemExit("Protocol changed")
    for block in order():
        for t in block:
            if path(t).exists():
                checked(t)
            elif path(t).with_suffix(".started").exists():
                raise SystemExit("Investigate incomplete trial before resuming")
    if all(path(t).exists() for block in order() for t in block):
        print("All slots checked. No generation.")
        return
    if not unit():
        raise SystemExit("Managed service required")
    with (
        authenticated(Settings()) as client,
        httpx.Client(base_url=ADDRESS, trust_env=False) as host,
    ):
        for k, block in enumerate(order()):
            pending = [t for t in block if not path(t).exists()]
            if not pending:
                continue
            idle(host)
            pre = sample()
            for t in pending:
                p = path(t)
                p.with_suffix(".started").touch(exist_ok=False)
                samples: list[Hardware] = []
                stop = Event()
                worker = Thread(target=watch, args=(stop, samples))
                worker.start()
                try:
                    response = client.post(
                        ROOT + "ai/vision/evaluate", json=t.model_dump()
                    )
                finally:
                    stop.set()
                    worker.join()
                    p.with_suffix(".samples").write_text(
                        json.dumps([h.model_dump() for h in samples])
                    )
                if not response.is_success:
                    code = response.json().get("code", "failure")
                    p.with_suffix(".started").write_text(code)
                    raise SystemExit(p.name + " " + code)
                p.write_bytes(response.content)
                r = checked(t)
                print(p.stem, r.verdict, round(r.elapsed_ms), flush=True)
            elapsed = idle(host)
            post = sample()
            (OUT / f"block-{k}.json").write_text(
                json.dumps(
                    dict(
                        before=pre.model_dump(),
                        after=post.model_dump(),
                        unload_s=elapsed,
                    )
                )
            )
            print("unloaded", k, elapsed, post.free_mib, flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "audit":
        audit()
        print("60 extension cases, 180 controls", protocol())
    elif sys.argv[1] == "run":
        run()
