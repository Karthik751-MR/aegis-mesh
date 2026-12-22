"""Local synthetic measurements via the real API and a disposable identity."""

import json
import os
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from threading import Event, Thread
from time import perf_counter

from aegis.api.app import create_app
from aegis.config import Settings
from aegis.core.inference import (
    CASES,
    MODEL,
    PINS,
    Answer,
    Diagnostics,
    Hardware,
    Pair,
    Status,
)
from aegis.core.telemetry import sample
from fastapi.testclient import TestClient

from scripts.auth_browser import isolated

ROOT = "/api/v1/"


def score(task: str, text: str) -> bool:
    normalized = text.lower().strip(" .\n")
    if task == "fact":
        return normalized == "mars"
    if task == "steps":
        return normalized == "open the box, inspect the label, close the box"
    if task == "compare":
        return (
            "B" in text
            and "C" in text
            and any(w in normalized for w in ("swap", "switch", "revers", "interchang"))
        )
    if task == "json":
        return Pair.model_validate_json(text).misplaced == ["B", "C"]
    return (
        any(
            w in normalized for w in ("exist", "missing", "found", "incorrect", "wrong")
        )
        and any(w in normalized for w in ("check", "verify", "ensure"))
        and "path" in normalized
    )


def watch(stop: Event, samples: list[Hardware]) -> None:
    while not stop.is_set():
        samples.append(sample())


@contextmanager
def authenticated(
    config: Settings, directory: Path | None = None
) -> Iterator[TestClient]:
    with isolated() as (db, account):
        settings = config.model_copy(
            update={
                "db": db,
                "environment": "test",
                "ui_origin": "http://127.0.0.1:5173",
            }
        )
        app = create_app(settings)
        app.state.evaluation_directory = directory
        with TestClient(
            app,
            base_url=settings.ui_origin,
            headers={"origin": settings.ui_origin, "x-aegis-csrf": "1"},
        ) as client:
            login = client.post(
                ROOT + "auth/login",
                json={
                    "email": account.email,
                    "password": account.password.get_secret_value(),
                },
            )
            login.raise_for_status()
            yield client


def run(config: Settings, smoke: bool) -> None:
    with authenticated(config) as client:
        status = client.get(ROOT + "ai/status")
        if status.status_code != 200:
            raise RuntimeError(status.json()["code"])
        info = Status.model_validate(status.json())
        model = os.environ.get("AEGIS_SMOKE_MODEL", MODEL) if smoke else MODEL
        if model not in PINS:
            raise RuntimeError("model_unapproved")
        selected = next((m for m in info.models if m.name == model), None)
        if not selected:
            raise RuntimeError("model_missing")
        print(info.model_dump_json())
        print("baseline", sample().model_dump_json())
        readings: list[Hardware] = []
        stop = Event()
        worker = Thread(target=watch, args=(stop, readings))
        worker.start()
        failures = 0
        attempted = 0
        passed = 0
        print(
            "initial residency",
            "loaded" if selected.loaded else "unloaded",
            "context",
            info.context,
            "limit",
            info.output_limit,
        )
        try:
            for task in ["fact"] if smoke else list(CASES) * 2:
                attempted += 1
                begin = perf_counter()
                response = client.post(
                    ROOT + "ai/generate" if smoke else ROOT + "ai/benchmark",
                    json={"model": model, "text": CASES[task]}
                    if smoke
                    else {"task": task},
                )
                elapsed = (perf_counter() - begin) * 1000
                if response.status_code != 200:
                    print(task, response.status_code, response.json()["code"])
                    failures += 1
                    if smoke or response.status_code in (503, 504):
                        break
                    continue
                answer = Answer.model_validate(response.json())
                correct = score(task, answer.output)
                passed += int(correct)
                print(
                    json.dumps(
                        {
                            "task": task,
                            "api_ms": round(elapsed, 2),
                            "correct": correct,
                            "schema_valid": True if task == "json" else None,
                            **answer.model_dump(
                                mode="json", exclude={"digest", "request_id", "output"}
                            ),
                        }
                    ),
                    flush=True,
                )
        finally:
            stop.set()
            worker.join()
        after = Diagnostics.model_validate(client.get(ROOT + "ai/diagnostics").json())
        print("after", after.model_dump_json())
        print("samples", len(readings))
        for field in (
            "used_mib",
            "free_mib",
            "gpu_percent",
            "ram_available_mib",
            "cpu_percent",
        ):
            values = [
                getattr(s, field) for s in readings if getattr(s, field) is not None
            ]
            if values:
                print(field, min(values), max(values))
        print(
            "attempts",
            attempted,
            "request failures",
            failures,
            "task checks passed",
            passed,
        )
        if failures:
            raise RuntimeError(f"{failures} failed request(s)")
