import asyncio
from unittest.mock import Mock
from uuid import uuid4

import pytest
from aegis.config import Settings
from aegis.core.inference import PINS, Failure, Prompt, Runtime
from aegis.core.policy import visual_scope
from aegis.core.vision import (
    CANDIDATES,
    TEXT,
    InferenceResourceBudget,
    MultimodalRequest,
    VisionResponse,
    VisualEvidence,
)
from pydantic import ValidationError


def sample() -> dict[str, object]:
    return dict(
        source="diagram",
        width=320,
        height=180,
        payload_bytes=1024,
        observed_ms=50,
        sensitive_regions_excluded=True,
    )


@pytest.mark.parametrize(
    ("key", "value"),
    [
        ("source", "url"),
        ("width", 0),
        ("height", 1025),
        ("payload_bytes", 1048577),
        ("width", "320"),
        ("marker", 46),
        ("sensitive_regions_excluded", False),
        ("image", "canary"),
        ("observed_ms", -1),
    ],
)
def test_metadata(key: str, value: object) -> None:
    with pytest.raises(ValidationError) as exc:
        VisualEvidence.model_validate({**sample(), key: value})
    assert "canary" not in str(exc.value)


def test_candidates_cannot_be_selected_for_text() -> None:
    assert "image" not in TEXT
    for m in CANDIDATES:
        assert str(m.name) not in PINS and m.measured_mib is None
        assert "image" in m.advertised
        with pytest.raises(ValidationError):
            Prompt.model_validate(dict(model=m.name, text="fixture"))


@pytest.mark.parametrize(
    ("name", "action", "clock", "cancelled", "code"),
    [
        ("qwen2.5:7b", "core.benchmark", 50, False, "unsupported_capability"),
        ("qwen2.5:0.5b", "core.benchmark", 50, False, "unsupported_capability"),
        (CANDIDATES[0].name, "core.benchmark", 60, False, "vision_unavailable"),
        (CANDIDATES[0].name, "rewind.preview", 60, False, "vision_denied"),
        (CANDIDATES[0].name, "core.benchmark", 1050, False, "stale_observation"),
        (CANDIDATES[0].name, "core.benchmark", 45, False, "stale_observation"),
        (CANDIDATES[0].name, "core.benchmark", 50, True, "cancelled"),
    ],
)
def test_no_provider(
    name: str, action: str, clock: int, cancelled: bool, code: str
) -> None:
    p = Mock()
    request = MultimodalRequest.model_validate(
        dict(model=name, operation="evaluation", request_id=uuid4(), evidence=sample())
    )
    with pytest.raises(Failure) as caught:
        asyncio.run(
            Runtime(Settings(environment="test"), p).visual(
                request, action=action, now_ms=clock, cancelled=cancelled
            )
        )
    assert caught.value.code == code and not p.mock_calls


@pytest.mark.parametrize(
    "operation", ["description", "question", "inference", "camera_analysis", "other"]
)
def test_no_consent_inheritance(operation: str) -> None:
    for action in (
        "rewind.camera",
        "rewind.preview",
        "rewind.markers",
        "rewind.analyze",
        "core.benchmark",
    ):
        assert not visual_scope(operation, action, browser_only=True)
    assert not visual_scope("registration", "rewind.markers")
    assert visual_scope("registration", "rewind.markers", browser_only=True)


def test_request_separation() -> None:
    r = dict(model=CANDIDATES[0].name, request_id=uuid4())
    for fields in [
        dict(operation="evaluation", evidence={**sample(), "source": "selected_crop"}),
        dict(operation="question", evidence=sample()),
        dict(operation="question", question="x" * 257, evidence=sample()),
    ]:
        with pytest.raises(ValidationError):
            MultimodalRequest.model_validate({**r, **fields})


def test_hypotheses_are_not_authority() -> None:
    data = dict(request_id=uuid4(), source="model_suggestion")
    obj = dict(
        category="tool", suggested_label="example", appearance="round", ambiguous=True
    )
    assert (
        VisionResponse.model_validate({**data, "objects": (obj,)}).objects[0].ambiguous
    )
    edits: list[dict[str, object]] = [
        dict(confidence=1),
        dict(x=0.4),
        dict(user_confirmed=True),
    ]
    for edit in edits:
        with pytest.raises(ValidationError):
            VisionResponse.model_validate({**data, "objects": ({**obj, **edit},)})
    assert (
        VisionResponse.model_validate({**data, "abstention": "unsupported"}).objects
        == ()
    )


@pytest.mark.parametrize(
    ("override", "result"),
    [
        ({}, "gpu"),
        ({"resident": True}, "blocked"),
        ({"free_vram_mib": 0}, "cpu"),
        ({"free_ram_mib": 900}, "blocked"),
        ({"image_tokens": 2000}, "blocked"),
        ({"free_ram_mib": 3200, "free_vram_mib": 3200}, "blocked"),
    ],
)
def test_resources(override: dict[str, object], result: str) -> None:
    b = InferenceResourceBudget.model_validate(
        {
            **dict(
                weights_mib=1100,
                encoder_mib=800,
                buffers_mib=1024,
                image_tokens=512,
                text_tokens=512,
                context=2048,
                kv_bytes_per_token=524288,
                reserve_mib=1024,
                free_ram_mib=8000,
                free_vram_mib=7000,
                resident=False,
            ),
            **override,
        }
    )
    assert b.required_mib == 3948 and b.placement() == result


def test_response_correlation_and_expiration() -> None:
    evidence = VisualEvidence.model_validate(sample())
    request = MultimodalRequest(
        request_id=uuid4(),
        model=CANDIDATES[0].name,
        evidence=evidence,
        operation="evaluation",
    )
    reply = VisionResponse(
        request_id=request.request_id, source="synthetic_stub", abstention="unsupported"
    )
    assert reply.current_for(request, now_ms=100, cancelled=False)
    assert not reply.current_for(request, now_ms=1050, cancelled=False)
    assert not reply.current_for(request, now_ms=100, cancelled=True)
    assert not reply.current_for(
        request.model_copy(update={"request_id": uuid4()}), now_ms=100, cancelled=False
    )
