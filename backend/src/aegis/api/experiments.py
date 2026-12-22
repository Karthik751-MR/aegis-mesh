"""Each advance obtains a fresh session, policy decision and audit correlation."""

from pathlib import Path
from time import perf_counter
from typing import Annotated, Literal
from uuid import UUID

from aegis.core.analysis import analysis
from aegis.core.evaluation import PRIVATE
from aegis.core.experiments import (
    Experiment,
    Options,
    fingerprint,
    metrics,
    now,
    read,
    rescore,
    result,
    save,
    schedule,
)
from aegis.core.inference import PINS, Failure
from aegis.core.policy import Closed
from aegis.core.reports import export
from fastapi import APIRouter, Depends, Request
from pydantic import Field
from starlette.concurrency import run_in_threadpool

from .accounts import WRITE_HEADERS
from .inference import Permit, guard, record, run

router = APIRouter(prefix="/ai/runs")
Access = Annotated[Permit, Depends(guard("core.benchmark"))]
Diagnostics = Annotated[Permit, Depends(guard("core.diagnostics"))]
Inventory = Annotated[Permit, Depends(guard("core.models"))]
active: set[UUID] = set()


def directory(request: Request, permit: Permit) -> Path:
    return getattr(
        request.app.state, "evaluation_directory", None
    ) or PRIVATE / "owners" / str(permit.uid)


class Cursor(Closed):
    offset: int = Field(ge=0, strict=True)


class Summary(Closed):
    id: UUID
    created: str
    options: Options
    attempted: int
    total: int
    failure: str | None = None


@router.get("")
def history(
    request: Request, permit: Access, diagnostics: Diagnostics
) -> list[Summary]:
    root = directory(request, permit)
    return [
        Summary(
            id=e.id,
            created=e.created,
            options=e.options,
            attempted=len(e.rows),
            total=e.total,
        )
        for path in sorted(
            [*root.glob("*.json"), *(PRIVATE / "baseline").glob("*.json")],
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )[:50]
        if (e := read(path.parent, UUID(path.stem))).options.split == "development"
    ]


class Detail(Closed):
    run: Experiment
    metrics: dict[str, object]
    analysis: dict[str, object]


@router.get("/{key}")
def detail(
    key: UUID,
    request: Request,
    permit: Access,
    diagnostics: Diagnostics,
    against: UUID | None = None,
    format: Literal["json", "md", "csv"] | None = None,
) -> Detail | str:
    root = directory(request, permit)

    def fetch(uid: UUID) -> Experiment:
        e = read(root if (root / f"{uid}.json").exists() else PRIVATE / "baseline", uid)
        if e.options.split != "development":
            raise Failure("reserved_split", 403)
        return rescore(e)

    e = fetch(key)
    if format:
        return export(e, format, fetch(against) if against else None)
    return Detail(run=e, metrics=metrics(e), analysis=analysis(e))


@router.post("", openapi_extra=WRITE_HEADERS)
def start(options: Options, request: Request, permit: Access) -> Summary:
    if options.split != "development" and not getattr(
        request.app.state, "evaluation_directory", None
    ):
        raise Failure("reserved_split", 403)
    c = permit.runtime.config
    if options.profile and not getattr(request.app.state, "evaluation_directory", None):
        raise Failure("isolated_only", 403)
    if options.limit > c.ai_max_output_tokens:
        raise Failure("inference_limit", 422)
    e = Experiment(
        options=options,
        digest=PINS[options.model],
        evaluator_version="1.1",
        prompt_version="1.1" if options.profile in ("E1", "F1") else "1.0",
        dataset_hash=fingerprint(options),
        context=c.ai_context_length,
        keep_alive=c.ai_model_keep_alive,
        timeout=c.ai_request_timeout,
        total=len(schedule(options)),
    )
    save(directory(request, permit), e)
    return Summary(
        id=e.id, created=e.created, options=e.options, attempted=0, total=e.total
    )


@router.post("/{key}", openapi_extra=WRITE_HEADERS)
async def advance(
    key: UUID, cursor: Cursor, request: Request, permit: Access, inventory: Inventory
) -> Summary:
    if key in active:
        raise Failure("already_running", 409)
    active.add(key)
    try:
        root = directory(request, permit)
        e = await run_in_threadpool(read, root, key)
        c = permit.runtime.config
        if (
            e.done
            or e.digest != PINS[e.options.model]
            or e.evaluator_version != "1.1"
            or e.prompt_version
            != ("1.1" if e.options.profile in ("E1", "F1") else "1.0")
            or len(e.rows) != cursor.offset
            or e.dataset_hash != fingerprint(e.options)
            or (e.context, e.timeout, e.keep_alive)
            != (c.ai_context_length, c.ai_request_timeout, c.ai_model_keep_alive)
        ):
            raise Failure("stale_checkpoint", 409)
        tasks = await run_in_threadpool(schedule, e.options)
        task = tasks[cursor.offset]
        prompt = e.options.prompt(task)
        state: Literal["cold", "warm", "unknown"] = "unknown"
        answer = None
        error = None
        version = e.runtime
        begin = perf_counter()
        try:
            info = await permit.runtime.bounded(permit.runtime.provider.status, 5)
            if (version and version != info.version) or (
                e.options.profile and info.version != "0.40.25"
            ):
                raise Failure("runtime_changed", 409)
            version = info.version
            selected = next(
                (
                    m
                    for m in info.models
                    if m.name == e.options.model and m.digest == e.digest
                ),
                None,
            )
            if not selected:
                raise Failure("model_missing")
            if await request.is_disconnected():
                raise Failure("cancelled", 499)
            state = "warm" if selected.loaded else "cold"
            answer = await run(request, permit, prompt)
        except Failure as exc:
            if state == "unknown":
                await run_in_threadpool(record, request, permit, exc.code)
            if exc.status in (409, 499):
                raise
            error = exc.code
        row = result(task, state, (perf_counter() - begin) * 1000, answer, error)
        row = row.model_copy(update={"scenario": prompt.text})
        e = e.model_copy(
            update={"runtime": version, "rows": [*e.rows, row], "updated": now()}
        )
        await run_in_threadpool(save, root, e)
        return Summary(
            id=e.id,
            created=e.created,
            options=e.options,
            attempted=len(e.rows),
            total=e.total,
            failure=error,
        )
    finally:
        active.discard(key)
