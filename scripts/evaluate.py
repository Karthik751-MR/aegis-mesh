"""Explicit real-model commands. Smoke advances the first three baseline slots."""

import argparse
import json
from pathlib import Path
from threading import Event, Thread
from uuid import UUID

from aegis.config import Settings
from aegis.core.evaluation import PRIVATE, load, validate
from aegis.core.experiments import Experiment, Options, metrics, read, save
from aegis.core.inference import Hardware

from scripts.benchmark import ROOT, authenticated, watch

RUNS = PRIVATE / "cli"


def capture(experiment: Experiment, samples: list[Hardware]) -> Experiment:
    previous = experiment.hardware or Hardware()

    def maximum(key: str) -> int | None:
        return max(
            (v for h in [previous, *samples] if (v := getattr(h, key)) is not None),
            default=None,
        )

    peak = experiment.peak_ram_mib
    try:
        ram = int(Path("/proc/meminfo").read_text().split()[1]) // 1024
        peak = max(
            (
                ram - h.ram_available_mib
                for h in samples
                if h.ram_available_mib is not None
            ),
            default=peak,
        )
        if peak is not None:
            peak = max(peak, experiment.peak_ram_mib or 0)
    except (OSError, ValueError, IndexError):
        pass
    hw = next((h for h in samples if h.gpu), previous)
    return experiment.model_copy(
        update=dict(
            samples=experiment.samples + len(samples),
            hardware=Hardware(
                gpu=hw.gpu,
                driver=hw.driver,
                total_mib=hw.total_mib,
                used_mib=maximum("used_mib"),
                gpu_percent=maximum("gpu_percent"),
            ),
            peak_ram_mib=peak,
        )
    )


def execute(
    options: Options,
    smoke: bool,
    fresh: bool,
    directory: Path = RUNS,
    settings: Settings | None = None,
    smoke_count: int = 3,
) -> None:
    marker = directory / "current"
    with authenticated(settings or Settings(), directory) as client:
        url = ROOT + "ai/runs"
        if fresh or not marker.exists():
            response = client.post(url, json=options.model_dump())
            response.raise_for_status()
            marker.write_text(response.json()["id"])
        key = UUID(marker.read_text())
        e = read(directory, key)
        if e.options != options:
            raise SystemExit(
                "Different checkpoint configuration. Supply matching options or --new."
            )
        until = min(smoke_count, e.total) if smoke else e.total
        if len(e.rows) >= until:
            print("Already recorded", key, len(e.rows))
            return
        stop = Event()
        samples: list[Hardware] = []
        worker = Thread(target=watch, args=(stop, samples))
        worker.start()
        try:
            for i in range(len(e.rows), until):
                response = client.post(f"{url}/{key}", json={"offset": i})
                if response.status_code != 200:
                    raise SystemExit(
                        "governance_denied"
                        if response.status_code == 403
                        else f"Paused at {i}: HTTP {response.status_code}"
                    )
                e = read(directory, key)
                row = e.rows[-1]
                print(
                    i + 1,
                    e.total,
                    row.case_id,
                    row.execution,
                    row.score.outcome if row.score else "-",
                    flush=True,
                )
                if not row.answer and row.execution != "provider_timeout":
                    raise SystemExit("Provider failed. Check runtime before resuming.")
        finally:
            stop.set()
            worker.join()
            save(directory, capture(read(directory, key), samples))
        print(json.dumps(metrics(e)))


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("action", choices=["validate", "smoke", "baseline", "report"])
    p.add_argument("--new", action="store_true")
    for field, default in Options().model_dump().items():
        if field == "profile":
            continue
        p.add_argument(
            "--" + field, default=default, type=int if isinstance(default, int) else str
        )
    args = vars(p.parse_args())
    action = args.pop("action")
    fresh = args.pop("new")
    if action == "validate":
        tasks = load() + load("validation")
        if (PRIVATE / "final.jsonl").exists():
            tasks += load("final")
        else:
            print("Private final file unavailable. Public splits only.")
        validate(tasks)
        print(len(tasks), "validated")
        return
    RUNS.mkdir(mode=0o700, parents=True, exist_ok=True)
    import fcntl

    with (RUNS / "lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if action == "report":
            from aegis.core.reports import export

            e = read(RUNS, UUID((RUNS / "current").read_text()))
            if e.options == Options() and e.done:
                save(PRIVATE / "baseline", e)
            for ext in ("json", "csv", "md"):
                path = PRIVATE / f"{e.id}.{ext}"
                path.write_text(export(e, ext))
                print(path)
        else:
            execute(Options.model_validate(args), action == "smoke", fresh)


if __name__ == "__main__":
    main()
