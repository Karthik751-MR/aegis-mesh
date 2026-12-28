"""Bounded loopback Ollama adapter. No redirects, downloads, proxy or retries."""

import asyncio
from base64 import b64decode
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from time import perf_counter
from typing import cast
from uuid import UUID

import httpx
from aegis.config import Settings
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .identity import Identification, ObjectEvidence, decode, prepare
from .inference import (
    LARGE,
    PINS,
    Answer,
    Diagnostics,
    Failure,
    Model,
    ModelName,
    Pair,
    Prompt,
    Status,
)
from .telemetry import sample
from .vision_evaluation import Reply, score
from .visual_decisions import decide, final_reply, measure, parse, requests_operation
from .vlm import TAG, VISION_PINS, Installation, Result, Trial, ready


class Wire(BaseModel):
    model_config = ConfigDict(strict=True, hide_input_in_errors=True)


class Version(Wire):
    version: str = Field(pattern=r"^\d+\.\d+\.\d+([-.][\w.-]+)?$", max_length=48)


class Details(Wire):
    family: str | None = None
    format: str | None = None
    parameter_size: str | None = Field(default=None, max_length=32)
    quantization_level: str | None = Field(default=None, max_length=32)


class Entry(Wire):
    capabilities: list[str] = Field(default_factory=list)
    name: str
    digest: str
    size: int = Field(ge=0)
    details: Details = Field(default_factory=Details)
    size_vram: int | None = Field(default=None, ge=0)
    remote_model: str | None = None
    remote_host: str | None = None


class Inventory(Wire):
    models: list[Entry]


class Chunk(Wire):
    model: str
    response: str
    done: bool
    done_reason: str | None = Field(default=None, pattern="^(stop|length|load|unload)$")
    eval_count: int | None = Field(default=None, ge=0)
    prompt_eval_count: int | None = Field(default=None, ge=0)
    load_duration: int | None = Field(default=None, ge=0)
    prompt_eval_duration: int | None = Field(default=None, ge=0)
    eval_duration: int | None = Field(default=None, ge=0)


def ms(value: int | None) -> float | None:
    return value / 1e6 if value is not None else None


def runtime_error(payload: bytes) -> Failure:
    lower = payload.lower()
    if any(
        word in lower
        for word in (
            b"out of memory",
            b"requires more",
            b"insufficient memory",
            b"unable to allocate",
        )
    ):
        return Failure("insufficient_memory")
    if b"not found" in lower:
        return Failure("model_missing")
    return Failure("model_load_failed")


class Ollama:
    def __init__(
        self, config: Settings, transport: httpx.AsyncBaseTransport | None = None
    ):
        self.config = config
        self.client = httpx.AsyncClient(
            base_url=config.ai_base_url,
            trust_env=False,
            follow_redirects=False,
            transport=transport,
            timeout=httpx.Timeout(
                config.ai_request_timeout, connect=config.ai_connect_timeout
            ),
            limits=httpx.Limits(max_connections=4),
            headers={"Accept-Encoding": "identity"},
        )

    async def close(self) -> None:
        await self.client.aclose()

    @asynccontextmanager
    async def response(
        self, path: str, body: dict[str, object] | None = None
    ) -> AsyncIterator[httpx.Response]:
        if not self.config.ai_enabled:
            raise Failure("ai_disabled")
        try:
            async with self.client.stream(
                "POST" if body else "GET", path, json=body
            ) as r:
                if r.headers.get("content-encoding", "identity") != "identity":
                    raise Failure("invalid_response", 502)
                if r.status_code != 200:
                    if body and r.status_code >= 400:
                        raise runtime_error(await self.read(r, 8192))
                    raise Failure("provider_error", 502)
                yield r
        except httpx.TimeoutException:
            raise Failure("provider_timeout", 504) from None
        except httpx.HTTPError:
            raise Failure("runtime_offline") from None
        except (ValueError, OverflowError, RecursionError):
            raise Failure("invalid_response", 502) from None

    async def read(self, r: httpx.Response, limit: int) -> bytes:
        data = bytearray()
        async for part in r.aiter_bytes():
            data.extend(part)
            if len(data) > limit:
                raise Failure("invalid_response", 502)
        return bytes(data)

    async def inventory(self, path: str) -> list[Entry]:
        async with self.response(path) as r:
            return Inventory.model_validate_json(await self.read(r, 1048576)).models

    @staticmethod
    def approved(
        entries: list[Entry], name: ModelName, *, installed: bool = False
    ) -> Entry | None:
        matches = [e for e in entries if e.name == name]
        if not matches:
            return None
        item = matches[0]
        if (
            len(matches) != 1
            or item.digest != PINS[name]
            or item.remote_host
            or item.remote_model
            or item.details.family not in (None, "qwen2")
            or item.details.format not in (None, "gguf")
            or item.details.quantization_level not in (None, "Q4_K_M")
            or item.details.parameter_size
            not in (None, "7.6B" if name == LARGE else "494.03M")
            or (
                installed
                and name == LARGE
                and (
                    item.size != 4683087332
                    or item.details.parameter_size != "7.6B"
                    or item.details.quantization_level != "Q4_K_M"
                )
            )
        ):
            raise Failure("model_unapproved")
        return item

    async def status(self) -> Status:
        async with self.response("/api/version") as r:
            version = Version.model_validate_json(await self.read(r, 1024)).version
        tags = await self.inventory("/api/tags")
        running = await self.inventory("/api/ps")
        models = []
        for name in PINS:
            item = self.approved(tags, name, installed=True)
            if item:
                models.append(
                    Model(
                        name=name,
                        digest=item.digest,
                        size_bytes=item.size,
                        parameters=item.details.parameter_size,
                        quantization=item.details.quantization_level,
                        loaded=self.approved(running, name) is not None,
                    )
                )
        return Status(
            version=version,
            checked_at=datetime.now(UTC),
            models=models,
            input_limit=self.config.ai_max_input_length,
            output_limit=self.config.ai_max_output_tokens,
            context=self.config.ai_context_length,
        )

    async def diagnostics(self) -> Diagnostics:
        running = await self.inventory("/api/ps")
        loaded = [
            (name, item) for name in PINS if (item := self.approved(running, name))
        ]
        hw = await asyncio.to_thread(sample)
        if not loaded and not running:
            return Diagnostics(hardware=hw, residency="unloaded")
        if len(loaded) != 1 or any(e.name in VISION_PINS for e in running):
            return Diagnostics(hardware=hw, residency="unknown")
        name, item = loaded[0]
        gpu = item.size_vram
        return Diagnostics(
            model=name,
            hardware=hw,
            model_vram_bytes=gpu,
            model_bytes=item.size,
            residency="unknown"
            if gpu is None or not item.size or gpu > item.size
            else "CPU"
            if gpu == 0
            else "GPU"
            if gpu == item.size
            else "mixed",
        )

    async def chunks(self, r: httpx.Response) -> AsyncIterator[Chunk]:
        pending = b""
        total = 0
        async for part in r.aiter_bytes():
            total += len(part)
            if total > 262144:
                raise Failure("output_limit", 502)
            lines = (pending + part).split(b"\n")
            pending = lines.pop()
            for line in lines:
                if line.strip():
                    yield self.parse(line)
        if pending.strip():
            yield self.parse(pending)

    def parse(self, line: bytes) -> Chunk:
        try:
            chunk = Chunk.model_validate_json(line)
        except ValidationError:
            if b'"error"' in line:
                raise runtime_error(line) from None
            raise
        return chunk

    async def generate(
        self, uid: UUID, prompt: Prompt, structured: bool = False
    ) -> Answer:
        started = perf_counter()
        if not self.approved(
            await self.inventory("/api/tags"), prompt.model, installed=True
        ):
            raise Failure("model_missing")
        running = await self.inventory("/api/ps")
        if any(item.name != prompt.model for item in running):
            raise Failure("model_in_use", 429)
        self.approved(running, prompt.model)
        c = self.config
        limit = prompt.max_tokens or c.ai_max_output_tokens
        body: dict[str, object] = {
            "model": prompt.model,
            "prompt": prompt.text,
            "stream": True,
            "keep_alive": c.ai_model_keep_alive,
            "options": {
                "num_ctx": c.ai_context_length,
                "num_predict": limit,
                "temperature": 0,
                "seed": getattr(prompt, "seed", 42),
            },
        }
        if structured:
            body["format"] = Pair.model_json_schema()
        elif schema := prompt.output_schema():
            body["format"] = schema
        first = None
        output = ""
        last = None
        count = 0
        async with self.response("/api/generate", body) as r:
            async for chunk in self.chunks(r):
                if last is not None or chunk.model != prompt.model:
                    raise Failure("invalid_response", 502)
                if chunk.response:
                    if first is None:
                        first = (perf_counter() - started) * 1000
                    output += chunk.response
                    count += 1
                if (
                    count > limit
                    or len(output) > 8192
                    or (chunk.eval_count or 0) > limit
                ):
                    raise Failure("output_limit", 502)
                if chunk.done:
                    last = chunk
        if last is None or not output.strip():
            raise Failure("invalid_response", 502)
        if structured:
            try:
                Pair.model_validate_json(output)
            except ValidationError:
                raise Failure("invalid_structured_output", 502) from None
        return Answer(
            request_id=uid,
            model=prompt.model,
            digest=PINS[prompt.model],
            output=output,
            reason=last.done_reason,
            input_tokens=last.prompt_eval_count,
            output_tokens=last.eval_count,
            load_ms=ms(last.load_duration),
            generation_ms=ms(last.eval_duration),
            first_token_ms=first,
            elapsed_ms=(perf_counter() - started) * 1000,
            tokens_per_second=last.eval_count * 1e9 / last.eval_duration
            if last.eval_duration and last.eval_count is not None
            else None,
        )

    async def installation(self, model: str = TAG) -> Installation:
        if self.config.ai_base_url != "http://127.0.0.1:11435":
            raise Failure("vision_denied", 403)
        if model not in VISION_PINS:
            raise Failure("model_unapproved")
        pin, size, parameters = VISION_PINS[model]
        async with self.response("/api/version") as r:
            version = Version.model_validate_json(await self.read(r, 1024)).version
        matches = [e for e in await self.inventory("/api/tags") if e.name == model]
        if not matches:
            raise Failure("model_missing")
        running = await self.inventory("/api/ps")
        warm = [e for e in running if e.name == model]
        if len(matches) != 1 or len(warm) > 1 or matches[0].size != size:
            raise Failure("model_unapproved")
        for item in matches + warm:
            if (
                item.digest != pin
                or item.remote_model
                or item.remote_host
                or item.details.family != "qwen3vl"
                or item.details.format != "gguf"
                or item.details.quantization_level != "Q4_K_M"
                or item.details.parameter_size != parameters
            ):
                raise Failure("model_unapproved")
        caps = matches[0].capabilities
        if not {"vision", "completion"} <= set(caps):
            raise Failure("unsupported_capability", 422)
        return Installation(
            version=version,
            model=model,
            digest=pin,
            size=size,
            capabilities=[x for x in ("completion", "vision", "tools") if x in caps],
            resident=warm[0].size if warm else None,
            vram=warm[0].size_vram if warm else None,
            conflict=len(running) != len(warm),
        )

    async def vision_preflight(self, model: str) -> Installation:
        before = await self.installation(model)
        if before.conflict:
            raise Failure("model_in_use", 429)
        warm = before.resident is not None
        hw = await asyncio.to_thread(sample)
        if not ready(hw.ram_available_mib or 0, hw.free_mib or 0, warm, model):
            raise Failure("insufficient_memory")
        return before

    async def vision_generation(
        self, before: Installation, body: dict[str, object]
    ) -> tuple[Chunk, Installation]:
        async with self.response("/api/generate", body) as r:
            chunk = self.parse(await self.read(r, 65536))
            if (
                chunk.model != before.model
                or not chunk.done
                or (chunk.eval_count or 0) > 96
                or len(chunk.response) > 8192
            ):
                raise Failure("invalid_response", 502)
        after = await self.installation(before.model)
        if after.conflict or not after.resident or after.version != before.version:
            raise Failure("stale_observation", 409)
        return chunk, after

    async def evaluate(self, uid: UUID, trial: Trial) -> Result:
        started = perf_counter()
        before = await self.vision_preflight(trial.model)
        warm = before.resident is not None
        start = perf_counter()
        body, image = trial.prepare(uid)
        prep = (perf_counter() - start) * 1000
        chunk, after = await self.vision_generation(before, body)
        case = trial.case()
        hypothesis = None
        decision = None
        if trial.variant in "EF":
            hypothesis = parse(chunk.response)
            png = b64decode(cast(list[str], body["images"])[0]) if image else None
            evidence = await asyncio.to_thread(measure, png, case.diagram.question)
            decision = decide(
                evidence,
                hypothesis,
                operation=requests_operation(case.diagram.question),
            )
            parsed = final_reply(decision) if hypothesis else None
            verdict = score(case, parsed.model_dump_json()) if parsed else "invalid"
        else:
            verdict = score(case, chunk.response)
            parsed = (
                Reply.model_validate_json(chunk.response)
                if verdict != "invalid"
                else None
            )
        return Result(
            request_id=uid,
            trial=trial,
            installation=after,
            image_sha256=image,
            raw=chunk.response,
            parsed=parsed,
            hypothesis=hypothesis,
            decision=decision,
            verdict=verdict,
            reason=chunk.done_reason,
            warm=warm,
            preprocess_ms=prep,
            elapsed_ms=(perf_counter() - started) * 1000,
            load_ms=ms(chunk.load_duration),
            prompt_ms=ms(chunk.prompt_eval_duration),
            generation_ms=ms(chunk.eval_duration),
            input_tokens=chunk.prompt_eval_count,
            output_tokens=chunk.eval_count,
            tokens_per_second=chunk.eval_count * 1e9 / chunk.eval_duration
            if chunk.eval_duration and chunk.eval_count is not None
            else None,
        )

    async def identify(self, uid: UUID, trial: ObjectEvidence) -> Identification:
        started = perf_counter()
        before = await self.vision_preflight(trial.model)
        warm = before.resident is not None
        body, image = await asyncio.to_thread(prepare, trial)
        if not trial.fresh():
            raise Failure("stale_observation", 409)
        chunk, after = await self.vision_generation(before, body)

        return Identification(
            request_id=uid,
            evidence=trial,
            installation=after,
            width=trial.crop.size * 4,
            height=trial.crop.size * 4,
            quality="limited"
            if trial.crop.size < 50
            else "cropped"
            if trial.crop.size < 100
            else "full",
            image_sha256=image,
            hypothesis=decode(chunk.response) if chunk.done_reason == "stop" else None,
            warm=warm,
            elapsed_ms=(perf_counter() - started) * 1000,
            load_ms=ms(chunk.load_duration),
            generation_ms=ms(chunk.eval_duration),
            reason=chunk.done_reason,
        )
