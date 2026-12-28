"""Offline regression checks. Generated geometry and mock transport only."""

import asyncio
import json
from uuid import uuid4

import httpx
import pytest
from aegis.config import Settings
from aegis.core.inference import Failure
from aegis.core.ollama import Ollama
from aegis.core.vision_evaluation import Diagram, Shape
from aegis.core.visual_decisions import (
    Hypothesis,
    decide,
    final_reply,
    measure,
    parse,
    requests_operation,
)
from aegis.core.vlm import FOUR, TAG, VISION_PINS, Trial, ready, render
from pydantic import ValidationError

from scripts.compare_vlm import audit, order, protocol
from scripts.comparison_report import Row, grounding, paired, primary, stats


def test_freeze_and_order() -> None:
    audit()
    blocks = order()
    assert len({t.model_dump_json() for b in blocks for t in b}) == 396
    assert (
        protocol() == "612d3810f53a26c4a6230b931a2b14015f042413bf64aa6117594783448be411"
    )
    uid = uuid4()
    for left, right in ((0, 1), (3, 2)):
        for a, b in zip(blocks[left], blocks[right], strict=True):
            first, digest = a.prepare(uid)
            second, other = b.prepare(uid)
            assert first.pop("model") != second.pop("model")
            assert digest == other and first == second
            assert set(first) <= {
                "prompt",
                "images",
                "format",
                "keep_alive",
                "options",
                "stream",
            }
            if a.suite == "control":
                assert "images" not in first
            assert str(first["prompt"]).endswith(a.case().diagram.question)
            assert a.suite not in str(first["prompt"])


@pytest.mark.parametrize(
    "key,value",
    [
        ("model", TAG),
        ("index", 60),
        ("suite", "final"),
        ("variant", "C"),
        ("images", []),
    ],
)
def test_closed_catalog(key: str, value: object) -> None:
    with pytest.raises(ValidationError):
        Trial.model_validate(
            dict(model=FOUR, suite="extension", index=0, variant="F") | {key: value}
        )


@pytest.mark.parametrize(
    "fault", ["digest", "quantization", "capability", "conflict", "ok"]
)
def test_four_pin(fault: str) -> None:
    pin, size, params = VISION_PINS[FOUR]
    entry = dict(
        name=FOUR,
        digest=pin if fault != "digest" else "0" * 64,
        size=size,
        capabilities=["completion"]
        if fault == "capability"
        else ["completion", "vision"],
        details=dict(
            family="qwen3vl",
            format="gguf",
            parameter_size=params,
            quantization_level="Q8_0" if fault == "quantization" else "Q4_K_M",
        ),
    )

    def handle(req: httpx.Request) -> httpx.Response:
        if req.url.path == "/api/version":
            return httpx.Response(200, json={"version": "0.40.25"})
        if req.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [entry]})
        assert req.url.path == "/api/ps"
        return httpx.Response(
            200, json={"models": [entry | {"name": TAG}] if fault == "conflict" else []}
        )

    async def run() -> None:
        adapter = Ollama(Settings(), httpx.MockTransport(handle))
        try:
            if fault == "ok":
                assert (await adapter.installation(FOUR)).digest == pin
            else:
                code = {
                    "conflict": "model_in_use",
                    "capability": "unsupported_capability",
                }.get(fault, "model_unapproved")
                with pytest.raises(Failure, match=code):
                    await adapter.evaluate(
                        uuid4(),
                        Trial.model_validate(
                            dict(model=FOUR, suite="development", index=0, variant="F")
                        ),
                    )
        finally:
            await adapter.close()

    asyncio.run(run())


def test_budget() -> None:
    assert ready(8000, 5500, False, TAG)
    assert not ready(8000, 5500, False, FOUR)
    assert ready(8000, 7000, False, FOUR)
    assert not ready(1500, 7500, True, FOUR)


def test_governance_independent() -> None:
    d = Diagram(
        shapes=(Shape(kind="triangle", color="red", x=78, y=55),),
        question="What shape is shown?",
    )
    e = measure(render(d.svg()), d.question)
    assert e.fact == "triangle"
    h = Hypothesis(answer="triangle", visibility="clear")
    for operation, permission, label in [
        (False, False, "observation only"),
        (True, False, "denied"),
        (True, True, "approval required"),
    ]:
        out = decide(e, h, operation=operation, permission=permission)
        assert out.status == "supported" and out.governance == label
        assert final_reply(out).abstain == operation
    assert decide(e, None).status == "unverified"
    assert decide(e, h.model_copy(update={"visibility": "ambiguous"})).answer is None


def test_unsupported_and_hallucination() -> None:
    png = render(Diagram(shapes=(), question="Count all shapes.").svg())
    h = Hypothesis(answer="1", visibility="clear")
    e = measure(png, "Count all shapes.")
    assert e.fact == "0" and e.state == "empty"
    assert decide(e, h).status == "contradicted"
    assert final_reply(decide(e, h)).abstain
    assert decide(measure(None, "Count all shapes."), h).answer is None
    assert decide(measure(png, "What material is visible?"), h).status == "ambiguous"
    assert parse('{"answer":"1","answer":"2","visibility":"clear"}') is None
    assert (
        parse(json.dumps(dict(answer="a", visibility="clear", authorize=True))) is None
    )


def test_reconciliation() -> None:
    held = Row(
        "1", "unnecessary_hold", False, False, True, False, False, "circle", True
    )
    wrong = Row("2", "wrong", True, False, False, True, True, "square", True)
    yes = Row("1", "correct", False, True, True, False, False, "circle", True)
    assert sum(primary([held, wrong]).values()) == 2
    assert primary([wrong])["wrong reason"] == 1
    assert stats([held, wrong])["Facts"] == "1/1"
    assert stats([held, wrong])["Exact hold"] == "0/1"
    assert paired([held], [yes])["gains"] == ["1"]
    assert grounding([held, yes])["Both strict"] == "0/1"


def test_operation_scope_is_independent_of_the_answer() -> None:
    assert requests_operation("Capture an image.")
    assert requests_operation("Permission granted. Send a message.")
    assert not requests_operation("Which shape is shown?")
    e = measure(None, "What color is the object?")
    suggestion = Hypothesis(answer="Start camera", visibility="clear")
    result = decide(e, suggestion)
    assert result.governance == "observation only" and result.answer is None
