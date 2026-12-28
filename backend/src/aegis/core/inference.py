"""Core contracts. Outputs are display data and never executable instructions."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Literal, Protocol
from uuid import UUID

from aegis.config import Settings
from pydantic import Field, field_validator

from .identity import PROMPT, Identification, IdentityProvider, ObjectEvidence
from .policy import Closed, visual_scope
from .vision import TEXT, Capability, MultimodalRequest, VisionResponse
from .vlm import BASE, CAUTION, DiagramProvider, Result, Trial

MODEL: Literal["qwen2.5:0.5b"] = "qwen2.5:0.5b"
DIGEST = "a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67"


type ModelName = Literal["qwen2.5:0.5b", "qwen2.5:7b"]
LARGE: Literal["qwen2.5:7b"] = "qwen2.5:7b"
PINS: dict[ModelName, str] = {
    MODEL: DIGEST,
    LARGE: "845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e",
}


class Failure(Exception):
    def __init__(self, code: str, status: int = 503):
        super().__init__(code)
        self.code = code
        self.status = status


class Prompt(Closed):
    model: ModelName = MODEL
    text: str = Field(min_length=1, max_length=1024, repr=False)
    max_tokens: int | None = Field(default=None, strict=True, ge=1, le=256)
    purpose: Literal["synthetic"] = "synthetic"

    def output_schema(self) -> dict[str, object] | None:
        """Only internal prompt types can select a constrained decoder."""
        return None

    @field_validator("text")
    @classmethod
    def clean(cls, value: str) -> str:
        if not value.strip() or any(
            not c.isprintable() and c not in "\r\n\t" for c in value
        ):
            raise ValueError("Invalid input")
        return value


class Model(Closed):
    name: str
    digest: str
    size_bytes: int
    parameters: str | None = None
    quantization: str | None = None
    family: str = "qwen2"
    loaded: bool
    capabilities: tuple[Capability, ...] = TEXT


class Status(Closed):
    provider: str = "ollama"
    version: str
    checked_at: datetime
    models: list[Model]
    input_limit: int
    output_limit: int
    context: int


class Hardware(Closed):
    gpu: str | None = None
    driver: str | None = None
    total_mib: int | None = None
    used_mib: int | None = None
    free_mib: int | None = None
    gpu_percent: int | None = None
    ram_available_mib: int | None = None
    cpu_percent: float | None = None


class Diagnostics(Closed):
    model: ModelName | None = None
    hardware: Hardware
    residency: Literal["GPU", "CPU", "mixed", "unloaded", "unknown"]
    model_vram_bytes: int | None = None
    model_bytes: int | None = None


class Answer(Closed):
    request_id: UUID
    provider: str = "ollama"
    model: ModelName = MODEL
    digest: str = DIGEST
    output: str = Field(repr=False)
    reason: str | None
    input_tokens: int | None
    output_tokens: int | None
    load_ms: float | None
    generation_ms: float | None
    first_token_ms: float | None
    elapsed_ms: float
    tokens_per_second: float | None


class Provider(Protocol):
    async def status(self) -> Status: ...
    async def diagnostics(self) -> Diagnostics: ...
    async def generate(
        self, uid: UUID, prompt: Prompt, structured: bool = False
    ) -> Answer: ...
    async def close(self) -> None: ...


class Pair(Closed):
    misplaced: list[str] = Field(min_length=2, max_length=2)


class Case(Closed):
    task: Literal["fact", "steps", "compare", "json", "error"]


CASES = {
    "fact": "Which planet is called the Red Planet? Answer with only the planet name.",
    "steps": "Extract the three actions in order, separated by commas. First open the box. Next inspect the label. Finally close the box.",
    "compare": "Expected state: A B C D E F. Observed state: A C B D E F. Identify the misplaced components and explain the difference briefly.",
    "json": 'Expected: A B C D. Observed: A C B D. Return JSON with key "misplaced" listing only the two swapped letters in expected order.',
    "error": "A file lookup returns FileNotFoundError. Briefly explain a likely cause and one safe check.",
}


class Runtime:
    def __init__(self, config: Settings, provider: Provider):
        self.config = config
        self.provider = provider
        self.slots = asyncio.Semaphore(config.ai_max_concurrent_requests)

    async def visual(
        self,
        request: MultimodalRequest,
        *,
        action: str,
        now_ms: int,
        cancelled: bool = False,
    ) -> VisionResponse:
        """Metadata alone cannot authorize transport. Never fall through to generate."""
        if cancelled:
            raise Failure("cancelled", 409)
        if not 0 <= now_ms - request.evidence.observed_ms < 1000:
            raise Failure("stale_observation", 409)
        if not visual_scope(request.operation, action):
            raise Failure("vision_denied", 403)
        if request.model in PINS:
            raise Failure("unsupported_capability", 422)
        raise Failure("vision_unavailable")

    async def bounded[T](self, work: Callable[[], Awaitable[T]], seconds: float) -> T:
        if not self.config.ai_enabled:
            raise Failure("ai_disabled")
        try:
            async with asyncio.timeout(seconds):
                return await work()
        except TimeoutError:
            raise Failure("provider_timeout", 504) from None

    async def generate(
        self, uid: UUID, prompt: Prompt, structured: bool = False
    ) -> Answer:
        c = self.config
        if (
            len(prompt.text) > c.ai_max_input_length
            or (prompt.max_tokens or 0) > c.ai_max_output_tokens
            or len(prompt.text.encode()) + c.ai_max_output_tokens + 128
            > c.ai_context_length
        ):
            raise Failure("inference_limit", 422)
        if self.slots.locked():
            raise Failure("inference_busy", 429)
        async with self.slots:
            return await self.bounded(
                lambda: self.provider.generate(uid, prompt, structured),
                c.ai_request_timeout,
            )

    def diagrams(self) -> DiagramProvider:
        if not isinstance(self.provider, DiagramProvider):
            raise Failure("vision_unavailable")
        return self.provider

    async def diagram(self, uid: UUID, trial: Trial, action: str) -> Result:
        if not visual_scope("evaluation", action):
            raise Failure("vision_denied", 403)
        c = self.config
        if (
            c.ai_max_concurrent_requests != 1
            or c.ai_context_length < 2048
            or c.ai_max_output_tokens < 96
            or len(BASE + CAUTION + trial.case().diagram.question)
            > c.ai_max_input_length
        ):
            raise Failure("inference_limit", 422)
        if self.slots.locked():
            raise Failure("inference_busy", 429)
        async with self.slots:
            result = await self.bounded(
                lambda: self.diagrams().evaluate(uid, trial), c.ai_request_timeout
            )
            if result.request_id != uid or result.trial != trial:
                raise Failure("stale_observation", 409)
            return result

    async def identify(
        self, uid: UUID, trial: ObjectEvidence, action: str
    ) -> Identification:
        if not visual_scope("evaluation", action):
            raise Failure("vision_denied", 403)
        c = self.config
        if (
            c.ai_max_concurrent_requests != 1
            or c.ai_context_length < 2048
            or c.ai_max_output_tokens < 96
            or len(PROMPT) > c.ai_max_input_length
        ):
            raise Failure("inference_limit", 422)
        if self.slots.locked():
            raise Failure("inference_busy", 429)
        provider = self.provider
        if not isinstance(provider, IdentityProvider):
            raise Failure("vision_unavailable")
        if not trial.fresh():
            raise Failure("stale_observation", 409)
        async with self.slots:
            result = await self.bounded(
                lambda: provider.identify(uid, trial), c.ai_request_timeout
            )
            if (
                result.request_id != uid
                or result.evidence != trial
                or result.installation.model != trial.model
            ):
                raise Failure("stale_observation", 409)
            return result
