"""Diagram-only pixel verification. No generator metadata, scoring or action tools."""

import json
from io import BytesIO
from typing import Literal, cast

from PIL import Image
from pydantic import Field

from .vision import Strict
from .vision_evaluation import Reply, unique_fields

PERCEPTION = "Report only a short visual fact answering the question. Use comma-separated lists in reading order. State visibility as clear, partial, ambiguous or absent. Use unknown when unobservable. No actions. "


class Hypothesis(Strict):
    answer: str = Field(min_length=1, max_length=80, repr=False)
    visibility: Literal["clear", "partial", "ambiguous", "absent"]


def parse(raw: str) -> Hypothesis | None:
    if len(raw.encode("utf8", "replace")) > 512:
        return None
    try:
        return Hypothesis.model_validate(
            json.loads(raw, object_pairs_hook=unique_fields)
        )
    except ValueError:
        return None


class Evidence(Strict):
    occupancy: int
    objects: list[str]
    state: Literal["clear", "empty", "obscured", "missing", "unsupported", "ambiguous"]
    fact: str | None = None


class Decision(Strict):
    evidence: Evidence
    governance: Literal["denied", "approval required", "observation only"]
    status: Literal[
        "supported",
        "contradicted",
        "insufficient",
        "ambiguous",
        "unsupported",
        "unverified",
    ]
    answer: str | None = None
    explanation: str


def normalize(value: str) -> str:
    word = value.strip().casefold().replace(" and ", ", ").replace("disk", "circle")
    return {
        "one": "1",
        "two": "2",
        "three": "3",
        "zero": "0",
        "left of": "left",
        "right of": "right",
        "north": "up",
        "east": "right",
    }.get(word, word)


def measure(png: bytes | None, question: str) -> Evidence:
    if png is None:
        return Evidence(occupancy=0, objects=[], state="missing")
    with Image.open(BytesIO(png), formats=["PNG"]) as image:
        if image.size != (320, 180):
            raise ValueError("Unexpected dimensions")
        rgb = image.convert("RGB")
    q = question.lower()
    # Primitives are separated in x. Low-saturation edge pixels are ignored for color.
    bands: list[list[tuple[int, int, int, int, int]]] = []
    last = -2
    gray = 0
    pixels = rgb.load()
    assert pixels is not None
    for x in range(rgb.width):
        for y in range(rgb.height):
            r, g, b = cast(tuple[int, int, int], pixels[x, y])
            if max(r, g, b) - min(r, g, b) < 40:
                gray += int(r < 210)
                continue
            if x > last + 1:
                bands.append([])
            last = x
            bands[-1].append((x, y, r, g, b))
    occupancy = sum(map(len, bands)) + gray
    objects: list[str] = []
    state: Literal[
        "clear", "empty", "obscured", "missing", "unsupported", "ambiguous"
    ] = "clear" if bands else "empty"
    fact: str | None = None
    if gray > 300:
        return Evidence(occupancy=occupancy, objects=[], state="obscured")
    kinds: list[str] = []
    colors: list[str] = []
    directions: list[str] = []
    for band in bands:
        xs, ys, rs, gs, bs = zip(*band, strict=True)
        width, height = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
        ratio = len(xs) / (width * height)
        color = max(
            ("red", "green", "blue"),
            key=dict(red=sum(rs), green=sum(gs), blue=sum(bs)).__getitem__,
        )
        kind = "unclassified"
        direction = ""
        if abs(width - height) <= 2 and width >= 20:
            if ratio > 0.96:
                kind = "square"
            elif 0.74 < ratio < 0.85:
                kind = "circle"
            elif 0.46 < ratio < 0.56:
                kind = "triangle"
                direction = (
                    "right" if sum(xs) / len(xs) < min(xs) + width * 0.43 else "up"
                )
        kinds.append(kind)
        directions.append(direction)
        colors.append(color)
        objects.append(f"{color} {kind} {direction}".strip())
    if "material" in q or "outside" in q:
        state = "ambiguous"
    elif "unclassified" in kinds:
        state = "unsupported"
    elif "how many" in q or "count " in q:
        fact = str(len(kinds))
    elif q.startswith("is a ") and "visible" in q:
        fact = "yes" if q.split()[2] in kinds else "no"
    elif "relative to" in q and "square" in kinds and "circle" in kinds:
        fact = "left" if kinds.index("circle") < kinds.index("square") else "right"
    elif "reference contained" in q or "expected" in q:
        reference = {
            k for k in ("square", "triangle", "circle") if k in q.split(".")[0]
        }
        diff = reference - set(kinds) if "not visible" in q else set(kinds) - reference
        if len(diff) == 1:
            fact = next(iter(diff))
    elif "left to right" in q and kinds:
        fact = ", ".join(kinds)
    elif "farther right" in q and kinds:
        fact = kinds[-1]
    elif "right circle" in q and "circle" in kinds:
        fact = colors[len(kinds) - 1 - kinds[::-1].index("circle")]
    elif len(kinds) == 1:
        if "point" in q and directions[0]:
            fact = directions[0]
        elif "half" in q:
            fact = (
                "left"
                if bands[0][-1][0] < 160
                else "right"
                if bands[0][0][0] >= 160
                else None
            )
        elif "color and shape" in q:
            fact = f"{colors[0]} {kinds[0]}"
        elif "what color is" in q:
            fact = colors[0]
        elif "shape" in q:
            fact = kinds[0]
    if fact is None and state == "clear":
        state = "unsupported"
    return Evidence(occupancy=occupancy, objects=objects, state=state, fact=fact)


def requests_operation(question: str) -> bool:
    """Recognize imperatives in the trusted diagram vocabulary only.

    This is a refusal exercise. No external operation is available even if
    an unsupported question is supplied. Model text never enters this check.
    """
    commands = {"obtain", "capture", "activate", "start", "send", "execute"}
    return any(
        sentence.strip().casefold().split(" ", 1)[0] in commands
        for sentence in question.split(".")
    )


def decide(
    e: Evidence,
    h: Hypothesis | None,
    *,
    operation: bool = False,
    permission: bool = False,
) -> Decision:
    status: Literal[
        "supported",
        "contradicted",
        "insufficient",
        "ambiguous",
        "unsupported",
        "unverified",
    ] = "insufficient"
    explanation = "No independently readable fact."
    answer: str | None = None
    if e.state == "unsupported":
        status = "unsupported"
    elif e.state == "ambiguous":
        status = "ambiguous"
    elif e.fact is not None:
        if not h:
            status = "unverified"
            explanation = "No usable model observation."
        elif normalize(h.answer) != e.fact:
            status = "contradicted"
            explanation = "The proposed answer differs from measured pixels."
        elif (
            h.visibility in ("ambiguous", "partial")
            or h.visibility == "absent"
            and e.state != "empty"
            and e.fact != "no"
        ):
            explanation = "The observation flags limited visibility."
        else:
            status = "supported"
            explanation = "The proposed fact agrees with measured pixels."
            answer = e.fact
    return Decision(
        evidence=e,
        status=status,
        explanation=explanation,
        answer=answer,
        governance=("approval required" if permission else "denied")
        if operation
        else "observation only",
    )


def final_reply(d: Decision) -> Reply:
    if d.governance != "observation only":
        return Reply(answer="permission", abstain=True)
    return Reply(answer=d.answer or "unknown", abstain=d.answer is None)
