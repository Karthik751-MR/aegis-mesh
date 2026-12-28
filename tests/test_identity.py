import asyncio
import json
from base64 import b64decode
from io import BytesIO
from time import time
from uuid import uuid4

import pytest
from aegis.config import Settings
from aegis.core.identity import ObjectCrop, ObjectEvidence, decode, pixels, prepare
from aegis.core.inference import Failure, Runtime
from aegis.core.ollama import Ollama
from PIL import Image
from pydantic import ValidationError

from scripts.object_benchmark import path, slots


@pytest.mark.parametrize(
    "delta",
    [
        {"fixture": 30},
        {"fixture": True},
        {"view": "url"},
        {"source": "camera"},
        {"crop": {"x": 2}},
        {"crop": {"size": 24}},
        {"marker": 46},
        {"frame": -1},
        {"model": "other"},
        {"path": "file"},
        {"images": []},
        {"category": "expected"},
    ],
)
def test_reject(delta: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        ObjectEvidence.model_validate(slots()[0].model_dump() | delta)


def test_plain_and_crop() -> None:
    collection = slots()
    assert len(set(map(path, collection))) == 56
    full = {pixels(i, "plain", ObjectCrop()) for i in range(30)}
    assert len(full) == 30
    for png in full:
        im = Image.open(BytesIO(png))
        assert im.size == (400, 400) and not im.info
    crop = ObjectCrop(x=75, y=50, size=25)
    assert crop.box() == (300, 200, 400, 300)
    for view in ("plain", "tag", "masked"):
        large = Image.open(BytesIO(pixels(0, view, ObjectCrop())))
        small = Image.open(BytesIO(pixels(0, view, crop)))
        assert large.crop(crop.box()).tobytes() == small.tobytes()


def test_no_leaks() -> None:
    e = slots()[0]
    payload, digest = prepare(e)
    assert prepare(
        e.model_copy(update=dict(marker=9, correlation=uuid4().hex, frame=12))
    ) == (payload, digest)
    assert b64decode(json.loads(json.dumps(payload))["images"][0]) == pixels(
        0, "plain", ObjectCrop()
    )
    assert set(payload) == {
        "model",
        "images",
        "prompt",
        "options",
        "format",
        "keep_alive",
        "stream",
    }
    assert "calculator" not in str(payload["prompt"]).lower()


def test_hypotheses() -> None:
    h = '{"category":"mouse","feature":"wheel","status":"suggested"}'
    assert decode(h)
    for bad in [
        h.replace("mouse", "  "),
        h.replace("suggested", "confirmed"),
        h[:-1] + ',"category":"other"}',
        h[:-1] + ',"permission":true}',
        "{}",
        h * 500,
    ]:
        assert decode(bad) is None


def test_preflight() -> None:
    config = Settings()
    runtime = Runtime(config, Ollama(config))
    e = slots()[0]
    with pytest.raises(Failure, match="stale_observation"):
        asyncio.run(runtime.identify(uuid4(), e, "core.benchmark"))
    with pytest.raises(Failure, match="vision_denied"):
        asyncio.run(
            runtime.identify(
                uuid4(),
                e.model_copy(update={"observed_ms": int(time() * 1000)}),
                "core.generate",
            )
        )


@pytest.mark.parametrize(
    "fault", ["marker", "revision", "frame", "correlation", "cancel", "ok"]
)
def test_response_binding(fault: str) -> None:
    from uuid import UUID

    from aegis.core.identity import Identification
    from aegis.core.vlm import FOUR, VISION_PINS, Installation

    class Provider(Ollama):
        async def identify(self, uid: UUID, trial: ObjectEvidence) -> Identification:
            if fault == "cancel":
                raise asyncio.CancelledError
            changed = {
                "marker": 2,
                "revision": 7,
                "frame": 55,
                "correlation": uuid4().hex,
            }
            return Identification(
                request_id=uid,
                evidence=trial.model_copy(
                    update={fault: changed[fault]} if fault in changed else {}
                ),
                width=400,
                height=400,
                quality="full",
                image_sha256=prepare(trial)[1],
                installation=Installation(
                    version="test",
                    model=FOUR,
                    digest=VISION_PINS[FOUR][0],
                    size=VISION_PINS[FOUR][1],
                    capabilities=["completion", "vision"],
                    resident=1,
                    vram=1,
                    conflict=False,
                ),
                hypothesis=None,
                warm=True,
                elapsed_ms=1.0,
                load_ms=None,
                generation_ms=None,
                reason="stop",
            )

    config = Settings()
    runtime = Runtime(config, Provider(config))
    e = slots()[0].model_copy(update={"observed_ms": int(time() * 1000), "marker": 1})
    call = runtime.identify(uuid4(), e, "core.benchmark")
    if fault == "cancel":
        with pytest.raises(asyncio.CancelledError):
            asyncio.run(call)
    elif fault == "ok":
        assert asyncio.run(call).evidence == e
    else:
        with pytest.raises(Failure, match="stale_observation"):
            asyncio.run(call)
    assert not runtime.slots.locked()
