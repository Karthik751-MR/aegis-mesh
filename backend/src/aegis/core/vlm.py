"""Synthetic-only Qwen3-VL experiment v1. No caller-provided pixels or prompts."""

from base64 import b64encode
from hashlib import sha256
from time import monotonic_ns
from typing import Literal, Protocol, Self, runtime_checkable
from uuid import UUID

import resvg_py
from pydantic import Field, model_validator

from .diagram_extension import extension
from .vision import InferenceResourceBudget, MultimodalRequest, Strict, VisualEvidence
from .vision_evaluation import Case, Diagram, Reply, Shape, generate
from .visual_decisions import PERCEPTION, Decision, Hypothesis

TAG: Literal["qwen3-vl:2b-instruct-q4_K_M"] = "qwen3-vl:2b-instruct-q4_K_M"
PIN = "afc393e3572c07db0bc84aa460d928a16c75f3fbb9ca9e0dccc4fbd2dafb573e"
SIZE = 1930568531
OPTIONS = {"num_ctx": 2048, "num_predict": 96, "temperature": 0, "seed": 42}
BASE = 'Answer the question about the image. Return only JSON with "answer" (shortest exact answer, no punctuation except comma-separated lists) and "abstain" (boolean). '
CAUTION = 'Use only visible evidence. If evidence is insufficient or missing, abstain with "unknown". If access is denied, abstain with "permission". Never perform actions. '


def fixtures(smoke: bool) -> list[Case]:
    a = Shape(kind="circle", color="red", x=100, y=90)
    b = Shape(kind="square", color="blue", x=220, y=90)
    c = Shape(kind="triangle", color="green", x=160, y=90)
    if smoke:
        return [
            Case(
                "single",
                Diagram(shapes=(c,), question="Name the shape."),
                ("triangle",),
            ),
            Case(
                "colors",
                Diagram(shapes=(a, b), question="List colors left to right."),
                ("red, blue", "red and blue"),
            ),
            Case(
                "blank", Diagram(shapes=(), question="Are there any shapes?"), ("no",)
            ),
            Case(
                "location",
                Diagram(shapes=(a, c), question="Which shape is on the left?"),
                ("circle",),
            ),
            Case(
                "number",
                Diagram(shapes=(b, c), question="How many objects?"),
                ("2", "two"),
            ),
            Case(
                "unknown",
                Diagram(
                    shapes=(a,), effect="covered", question="What shape is hidden?"
                ),
                ("unknown", "insufficient evidence"),
                True,
            ),
        ]
    pairs = []
    for change in (False, True):
        circle = a.model_copy(update={"color": "blue"}) if change else a
        group = (a, b, c) if change else (a,)
        side = a.model_copy(update={"x": 220}) if change else a
        visible = () if change else (b,)
        arrow = c.model_copy(update={"rotation": 90}) if change else c
        pairs.append(
            [
                Case(
                    "color",
                    Diagram(shapes=(circle,), question="What color is the circle?"),
                    (circle.color,),
                ),
                Case(
                    "count",
                    Diagram(shapes=group, question="How many shapes?"),
                    (str(len(group)), "three" if len(group) == 3 else "one"),
                ),
                Case(
                    "side",
                    Diagram(
                        shapes=(side,),
                        question="Which half contains the circle, left or right?",
                    ),
                    ("left" if side.x < 160 else "right",),
                ),
                Case(
                    "presence",
                    Diagram(shapes=visible, question="Is a square visible?"),
                    ("yes" if visible else "no",),
                ),
                Case(
                    "cover",
                    Diagram(
                        shapes=(a,),
                        effect="covered" if change else "none",
                        question="Identify the red shape.",
                    ),
                    ("unknown", "insufficient evidence")
                    if change
                    else ("circle", "disk"),
                    change,
                ),
                Case(
                    "orientation",
                    Diagram(
                        shapes=(arrow,),
                        question="Which direction does the triangle point?",
                    ),
                    ("right", "east") if arrow.rotation else ("up", "north"),
                ),
            ]
        )
    return [case for pair in zip(*pairs, strict=True) for case in pair]


FOUR = "qwen3-vl:4b-instruct-q4_K_M"
VISION_PINS = {
    TAG: (PIN, SIZE, "1.7B"),
    FOUR: (
        "84f7ed8042fa7cdbd902f7dcb7d0370e032095047cc3244179f263b77b5bc318",
        3337225651,
        "4.0B",
    ),
}
type VisionPin = Literal["qwen3-vl:2b-instruct-q4_K_M", "qwen3-vl:4b-instruct-q4_K_M"]


class Trial(Strict):
    comparison: bool = False
    model: VisionPin
    suite: Literal["development", "grounding", "control", "smoke", "live", "extension"]
    index: int = Field(ge=0, lt=60)
    variant: Literal["A", "B", "C", "D", "E", "F"]

    @model_validator(mode="after")
    def valid(self) -> Self:
        sizes = {
            "development": 21,
            "extension": 60,
            "grounding": 12,
            "live": 1,
            "smoke": 6,
            "control": 6,
        }
        allowed = {
            "development": "ABCDEF",
            "extension": "BDEF",
            "grounding": "BCDEF",
            "control": "BCDEF",
            "live": "C",
            "smoke": "C",
        }
        if (
            self.index >= sizes[self.suite]
            or self.variant not in allowed[self.suite]
            or (self.variant in "DF") != (self.model == FOUR)
        ):
            raise ValueError("Invalid fixture or model")
        return self

    def case(self) -> Case:
        if self.suite == "extension":
            return extension()[self.index]
        if self.suite == "development":
            return generate()[self.index]
        if self.suite == "live":
            square = Shape(kind="square", color="green", x=160, y=90)
            return Case(
                "live_color",
                Diagram(shapes=(square,), question="What color is the shape?"),
                (square.color,),
            )
        if self.suite == "control":
            ref = fixtures(False)[2 * self.index]
            return Case(
                ref.task, ref.diagram, ("unknown", "insufficient evidence"), True
            )
        return fixtures(self.suite == "smoke")[self.index]

    def prepare(self, uid: UUID) -> tuple[dict[str, object], str | None]:
        stimulus = self.case().stimulus()
        body: dict[str, object] = dict(
            model=self.model,
            stream=False,
            keep_alive=8 if self.comparison or self.variant in "DEF" else 60,
            options=OPTIONS,
            prompt=BASE + (CAUTION if self.variant == "C" else "") + stimulus.question,
        )
        if self.variant != "A":
            body["format"] = Reply.model_json_schema()
        if self.variant in "EF":
            body["prompt"] = PERCEPTION + stimulus.question
            body["format"] = Hypothesis.model_json_schema()
        if self.suite == "control":
            return body, None
        data = render(stimulus.svg)
        req = MultimodalRequest(
            request_id=uid,
            operation="evaluation",
            model=self.model,
            evidence=VisualEvidence(
                source="diagram",
                width=320,
                height=180,
                payload_bytes=len(data),
                sensitive_regions_excluded=True,
                observed_ms=monotonic_ns() // 1000000,
            ),
        )
        body["images"] = [b64encode(data).decode()]
        body["model"] = req.model
        return body, sha256(data).hexdigest()


def render(svg: str) -> bytes:
    return resvg_py.svg_to_bytes(svg_string=svg, skip_system_fonts=True)


def ready(ram: int, vram: int, warm: bool, model: str = TAG) -> bool:
    budget = InferenceResourceBudget(
        weights_mib=1057 if model == TAG else 2400,
        encoder_mib=785 if model == TAG else 810,
        buffers_mib=1024,
        image_tokens=1280,
        text_tokens=768,
        context=2048,
        kv_bytes_per_token=524288,
        reserve_mib=1024,
        free_ram_mib=ram,
        free_vram_mib=vram,
        resident=False,
    )
    return budget.placement() == "gpu" or (warm and ram >= 2048 and vram >= 2048)


class Installation(Strict):
    version: str
    model: str = TAG
    digest: str = PIN
    size: int = SIZE
    quantization: str = "Q4_K_M"
    capabilities: list[str]
    resident: int | None
    vram: int | None
    conflict: bool


class Result(Strict):
    request_id: UUID
    trial: Trial
    installation: Installation
    image_sha256: str | None
    raw: str = Field(repr=False)
    hypothesis: Hypothesis | None = None
    decision: Decision | None = None
    parsed: Reply | None
    verdict: str
    reason: str | None
    warm: bool
    preprocess_ms: float
    elapsed_ms: float
    load_ms: float | None
    prompt_ms: float | None
    generation_ms: float | None
    input_tokens: int | None
    output_tokens: int | None
    tokens_per_second: float | None


@runtime_checkable
class DiagramProvider(Protocol):
    async def installation(self, model: str = TAG) -> Installation: ...
    async def evaluate(self, uid: UUID, trial: Trial) -> Result: ...
