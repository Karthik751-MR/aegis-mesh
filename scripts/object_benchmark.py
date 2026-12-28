"""Object development v1, prompt v2. Fixed choices, no corrections and no semantic retries."""

import json
import sys
from collections import Counter
from hashlib import sha256
from math import ceil
from pathlib import Path
from statistics import median
from threading import Event, Thread
from time import time
from uuid import uuid4

import httpx
from aegis.config import Settings
from aegis.core.identity import Identification, ObjectEvidence, prepare
from aegis.core.inference import Hardware
from aegis.core.vlm import FOUR, TAG, VISION_PINS

from scripts.ai import ADDRESS, unit
from scripts.benchmark import ROOT, authenticated, watch
from scripts.compare_vlm import idle

OUT = Path(".aegis/evaluation/objects-v2")
SIX = [
    "calculator|scientific calculator",
    "mouse|computer mouse|wireless mouse",
    "notebook|writing notebook|notebooks|open notebook",
    "charger|wall charger|usb charger|power adapter|phone charger|usb wall charger",
    "pencil case|pen box|pencil box|pen case",
    "usb adapter|usb adaptor|lightning adapter",
]
LABELS = SIX * 2 + [
    a
    for a in [
        "pen|ballpoint pen|fountain pen",
        "scissors|pair of scissors",
        "water bottles|water bottle|bottles|bottle",
        "keyboard|computer keyboard",
        "remote control|remote|tv remote",
        "mobile phone|cell phone|phone|mobile phones|cell phones",
        "headphones|headset",
        "usb drive|flash drive|usb flash drive|pen drive",
    ]
    for _ in range(2)
]
ALTERNATIVES = {
    2: "book|open book|journal",
    4: "pouch|zippered pouch",
    5: "adapter|connector",
    8: "books|journals|stationery",
    9: "adapter|ac adapter",
    10: "colored pencils|pencils|box of colored pencils",
    11: "adapter|connector|usb connector",
    23: "phones|telephones",
    27: "usb stick",
}


def slots() -> list[ObjectEvidence]:
    return [
        ObjectEvidence.model_validate(
            dict(
                source="development-v1",
                fixture=i,
                view=view,
                crop=dict(size=size),
                marker=None,
                frame=0,
                revision=1,
                observed_ms=1,
                correlation="0" * 32,
                model=model,
            )
        )
        for model in (FOUR, TAG)
        for view, size, indices in [
            ("plain", 100, range(30) if model == FOUR else [0, 1, 2, 3, 4, 5, 28, 29]),
            ("tag", 100, range(6)),
            ("masked", 100, range(6)),
            ("plain", 25, range(6)),
        ]
        if model == FOUR or (view == "plain" and size == 100)
        for i in indices
    ]


def path(e: ObjectEvidence) -> Path:
    return OUT / f"{e.model[9]}-{e.fixture:02}-{e.view}-{e.crop.size}.json"


def checked(e: ObjectEvidence) -> Identification:
    r = Identification.model_validate_json(path(e).read_bytes())
    if (
        r.evidence.model_copy(
            update=dict(correlation=e.correlation, observed_ms=e.observed_ms)
        )
        != e
        or r.image_sha256 != prepare(e)[1]
        or r.installation.model != e.model
        or r.installation.quantization != "Q4_K_M"
        or "vision" not in r.installation.capabilities
        or r.installation.digest != VISION_PINS[e.model][0]
    ):
        raise ValueError("Checkpoint mismatch")
    return r


def score(i: int, r: Identification) -> str:
    h = r.hypothesis
    if not h:
        return "invalid"
    if h.status != "suggested":
        return "withheld"
    if i >= 28:
        return "unsupported"
    name = h.category.lower().strip(" .")
    if name in LABELS[i].split("|"):
        return "match"
    if name in ALTERNATIVES.get(i, "").split("|"):
        return "alternative"
    return "other"


def protocol() -> str:
    return sha256(
        json.dumps([prepare(e)[0] for e in slots()], sort_keys=True).encode()
    ).hexdigest()


def run() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    key = protocol()
    stamp = OUT / "protocol"
    if not stamp.exists():
        stamp.write_text(key)
    if stamp.read_text() != key:
        raise SystemExit("Changed protocol")
    pending = []
    for e in slots():
        if path(e).exists():
            checked(e)
        elif path(e).with_suffix(".started").exists():
            raise SystemExit("Incomplete request")
        else:
            pending.append(e)
    if not pending:
        return
    if not unit():
        raise SystemExit("Managed service required")
    with (
        authenticated(Settings()) as client,
        httpx.Client(base_url=ADDRESS, trust_env=False) as host,
    ):
        previous = ""
        for index, e in enumerate(pending):
            if e.model != previous or index % 12 == 0:
                idle(host)
                previous = e.model
            p = path(e)
            p.with_suffix(".started").touch(exist_ok=False)
            samples: list[Hardware] = []
            stop = Event()
            worker = Thread(target=watch, args=(stop, samples))
            worker.start()
            try:
                response = client.post(
                    ROOT + "ai/vision/identify",
                    json=e.model_dump()
                    | dict(observed_ms=int(time() * 1000), correlation=uuid4().hex),
                )
            finally:
                stop.set()
                worker.join()
                p.with_suffix(".samples").write_text(
                    json.dumps([h.model_dump() for h in samples])
                )
            if not response.is_success:
                raise SystemExit(
                    p.name
                    + " "
                    + str(response.status_code)
                    + " "
                    + response.json().get("code", "failed")
                )
            p.write_bytes(response.content)
            print(p.stem, round(checked(e).elapsed_ms), flush=True)
        idle(host)


def report() -> None:
    if (OUT / "protocol").read_text() != protocol():
        raise SystemExit("Changed protocol")
    rows = []
    for model in (FOUR, TAG):
        warm = []
        peaks: list[int] = []
        groups: dict[str, Counter[str]] = {}
        for e in slots():
            if e.model != model:
                continue
            r = checked(e)
            if r.warm:
                warm.append(r.elapsed_ms)
            else:
                print(
                    model,
                    "cold ms",
                    round(r.elapsed_ms),
                    "resident/VRAM",
                    r.installation.resident,
                    r.installation.vram,
                )
            peaks.extend(
                h["used_mib"]
                for h in json.loads(path(e).with_suffix(".samples").read_text())
                if h["used_mib"]
            )
            group = (
                "negative"
                if e.fixture >= 28
                else "crop"
                if e.crop.size == 25
                else e.view
            )
            verdict = score(e.fixture, r)
            groups.setdefault(group, Counter())[verdict] += 1
            rows.append(
                dict(
                    slot=e.fixture,
                    model=model,
                    group=group,
                    outcome=verdict,
                    warm=r.warm,
                    ms=round(r.elapsed_ms),
                )
            )
        print(
            groups,
            "warm median/P95 ms",
            round(median(warm)),
            round(sorted(warm)[ceil(len(warm) * 0.95) - 1]),
            "peak MiB",
            max(peaks, default=None),
        )

    (OUT / "summary.json").write_text(
        json.dumps(dict(protocol=protocol(), results=rows), indent=2) + "\n"
    )


if __name__ == "__main__":
    if sys.argv[1:] == ["run"]:
        run()
    report()
