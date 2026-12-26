"""Closed visual contracts. No image buffers, file paths or provider transport."""

from typing import Literal, Self
from uuid import UUID

from pydantic import ConfigDict, Field, computed_field, model_validator

from .policy import Closed

type Operation = Literal[
    "evaluation",
    "registration",
    "description",
    "question",
    "inference",
    "camera_analysis",
]
type Capability = Literal[
    "text",
    "structured_json",
    "provider_stream",
    "image",
    "vqa",
    "description",
    "multi_image",
    "spatial",
]
TEXT: tuple[Capability, ...] = ("text", "structured_json", "provider_stream")
type VisionName = Literal[
    "qwen3-vl:2b-instruct-q4_K_M",
    "qwen3-vl:4b-instruct-q4_K_M",
    "qwen3-vl:8b-instruct-q4_K_M",
]


class VisionModelDescriptor(Closed):
    name: VisionName
    download_mb: int = Field(gt=0)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def estimated_mib(self) -> int:
        # Approximate package incl. projector, plus 1 GiB each for KV and buffers.
        return (self.download_mb * 1_000_000 + 1048575) // 1048576 + 2048

    advertised: tuple[Capability, ...] = (
        "text",
        "image",
        "vqa",
        "description",
        "spatial",
        "multi_image",
    )
    state: Literal["research_only"] = "research_only"
    measured_mib: None = None


CANDIDATES = (
    VisionModelDescriptor(name="qwen3-vl:2b-instruct-q4_K_M", download_mb=1900),
    VisionModelDescriptor(name="qwen3-vl:4b-instruct-q4_K_M", download_mb=3300),
    VisionModelDescriptor(name="qwen3-vl:8b-instruct-q4_K_M", download_mb=6200),
)


class Strict(Closed):
    model_config = ConfigDict(strict=True)


class VisualEvidence(Strict):
    source: Literal["diagram", "selected_crop"]
    width: int = Field(ge=1, le=1024)
    height: int = Field(ge=1, le=1024)
    payload_bytes: int = Field(ge=1, le=1048576)
    sensitive_regions_excluded: bool
    observed_ms: int = Field(ge=0)

    @model_validator(mode="after")
    def minimum_scope(self) -> Self:
        if not self.sensitive_regions_excluded:
            raise ValueError("Exclusion required")
        return self

    marker: int | None = Field(default=None, ge=0, le=45)


class MultimodalRequest(Strict):
    request_id: UUID
    operation: Operation
    model: VisionName | Literal["qwen2.5:0.5b", "qwen2.5:7b"]
    evidence: VisualEvidence
    question: str | None = Field(default=None, min_length=1, max_length=256, repr=False)

    @model_validator(mode="after")
    def route(self) -> Self:
        if (self.operation == "question") != (self.question is not None) or (
            self.question is not None and not self.question.strip()
        ):
            raise ValueError("Invalid question scope")
        if self.operation == "evaluation" and self.evidence.source != "diagram":
            raise ValueError("Synthetic only")
        return self


class ObjectHypothesis(Strict):
    category: str = Field(min_length=1, max_length=48, repr=False)
    suggested_label: str = Field(min_length=1, max_length=64, repr=False)
    appearance: str = Field(min_length=1, max_length=192, repr=False)
    ambiguous: bool
    marker: int | None = Field(default=None, ge=0, le=45)


class VisionResponse(Strict):
    request_id: UUID
    source: Literal["synthetic_stub", "model_suggestion"]
    objects: tuple[ObjectHypothesis, ...] = Field(default=(), max_length=16, repr=False)
    abstention: (
        Literal["ambiguous", "unsupported", "insufficient_evidence", "permission"]
        | None
    ) = None

    @model_validator(mode="after")
    def consistent(self) -> Self:
        if bool(self.objects) == bool(self.abstention):
            raise ValueError("Expected hypotheses or abstention")
        return self

    def current_for(
        self, request: MultimodalRequest, *, now_ms: int, cancelled: bool
    ) -> bool:
        """Correlation and freshness only. Never substitutes for policy revalidation."""
        return (
            not cancelled
            and self.request_id == request.request_id
            and 0 <= now_ms - request.evidence.observed_ms < 1000
            and all(
                o.marker is None or o.marker == request.evidence.marker
                for o in self.objects
            )
        )


class InferenceResourceBudget(Strict):
    weights_mib: int = Field(gt=0)
    encoder_mib: int = Field(gt=0)
    buffers_mib: int = Field(gt=0)
    image_tokens: int = Field(gt=0, le=4096)
    text_tokens: int = Field(gt=0, le=8192)
    context: int = Field(gt=0, le=8192)
    kv_bytes_per_token: int = Field(gt=0)
    reserve_mib: int = Field(gt=0)
    free_ram_mib: int = Field(ge=0)
    free_vram_mib: int = Field(ge=0)
    resident: bool

    @property
    def required_mib(self) -> int:
        return (
            self.weights_mib
            + self.encoder_mib
            + self.buffers_mib
            + (self.context * self.kv_bytes_per_token + 1048575) // 1048576
        )

    def placement(self) -> Literal["blocked", "gpu", "cpu"]:
        if self.resident or self.text_tokens + self.image_tokens > self.context:
            return "blocked"
        free = self.free_ram_mib - self.reserve_mib
        if free < self.buffers_mib:
            return "blocked"
        if self.required_mib + self.reserve_mib <= self.free_vram_mib:
            return "gpu"
        return "cpu" if self.required_mib <= free else "blocked"
