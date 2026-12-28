"""Synthetic HTTP transport only. No installed model required."""

import asyncio
import json
from base64 import b64decode
from pathlib import Path
from uuid import UUID, uuid4

import httpx
import pytest
from aegis.config import Settings
from aegis.core.inference import Failure, Hardware, Runtime
from aegis.core.ollama import Ollama
from aegis.core.vlm import PIN, SIZE, TAG, Result, Trial, ready
from pydantic import ValidationError

from scripts.vlm import compare, cross_check, trials

TRIAL = trials("development")[0]
ENTRY = dict(
    name=TAG,
    digest=PIN,
    size=SIZE,
    capabilities=["completion", "vision"],
    details=dict(
        family="qwen3vl",
        format="gguf",
        quantization_level="Q4_K_M",
        parameter_size="1.7B",
    ),
)


@pytest.mark.parametrize(
    "bad",
    [
        {"index": 21},
        {"index": -1},
        {"index": True},
        {"model": "qwen2.5:7b"},
        {"model": "qwen3-vl:4b-instruct-q4_K_M"},
        {"suite": "final"},
        {"suite": "validation"},
        {"variant": "Z"},
        {"path": "/tmp/a"},
        {"url": "https://invalid"},
        {"images": ["base64"]},
        {"width": 20},
        {"prompt": "override"},
    ],
)
def test_only_catalog_identifiers(bad: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        Trial.model_validate(TRIAL.model_dump() | bad)


def test_pixel_isolation_and_controls() -> None:
    uid = uuid4()
    a, b, c = [trial.prepare(uid)[0] for trial in trials("development")[:3]]
    assert a == {k: v for k, v in b.items() if k != "format"}
    assert b["format"] == c["format"] and b["prompt"] != c["prompt"]
    assert "circle" not in json.dumps(a) and set(a) == {
        "model",
        "stream",
        "keep_alive",
        "options",
        "prompt",
        "images",
    }
    pairs = trials("grounding")
    for i in range(6):
        left, right, control = [
            t.prepare(uid)[0] for t in (pairs[i * 2], pairs[i * 2 + 1], pairs[12 + i])
        ]
        assert left.pop("images") != right.pop("images") and left == right == control


def test_memory_limits() -> None:
    assert ready(8192, 6400, False)
    assert not ready(8192, 3000, False)
    assert not ready(0, 8000, True)
    assert not ready(8192, 0, True)


@pytest.mark.parametrize(
    ("fault", "code"),
    [
        ("pin", "model_unapproved"),
        ("remote", "model_unapproved"),
        ("capabilities", "unsupported_capability"),
        ("missing", "model_missing"),
        ("offline", "runtime_offline"),
        ("busy", "model_in_use"),
        ("memory", "insufficient_memory"),
        ("timeout", "provider_timeout"),
        ("tag", "invalid_response"),
        ("stale", "stale_observation"),
        ("scope", "vision_denied"),
        ("cancel", "cancelled"),
        ("ok", ""),
        ("bad_json", ""),
    ],
)
def test_adapter(fault: str, code: str, monkeypatch: pytest.MonkeyPatch) -> None:
    sent: list[httpx.Request] = []
    monkeypatch.setattr(
        "aegis.core.ollama.sample",
        lambda: Hardware(
            ram_available_mib=8000, free_mib=0 if fault == "memory" else 7000
        ),
    )

    async def handle(req: httpx.Request) -> httpx.Response:
        if fault == "offline":
            raise httpx.ConnectError("offline")
        if req.url.path == "/api/version":
            return httpx.Response(200, json={"version": "0.40.25"})
        if req.url.path == "/api/tags":
            changes: dict[str, dict[str, object]] = {
                "pin": {"digest": "bad"},
                "remote": {"remote_host": "invalid"},
                "capabilities": {"capabilities": []},
            }
            item = ENTRY | changes.get(fault, {})
            return httpx.Response(
                200, json={"models": [] if fault == "missing" else [item]}
            )
        if req.url.path == "/api/ps":
            runners = (
                [ENTRY | {"name": "other"}]
                if fault == "busy"
                else [ENTRY]
                if sent and fault != "stale"
                else []
            )
            return httpx.Response(200, json={"models": runners})
        assert req.url.path == "/api/generate"
        sent.append(req)
        png = b64decode(json.loads(req.content)["images"][0])
        assert png[:8] == b"\x89PNG\r\n\x1a\n" and png[16:24] == bytes.fromhex(
            "00000140000000b4"
        )
        if fault == "timeout":
            raise httpx.ReadTimeout("late")
        if fault == "cancel":
            raise asyncio.CancelledError
        return httpx.Response(
            200,
            json=dict(
                model="other" if fault == "tag" else TAG,
                done=True,
                response="{}"
                if fault == "bad_json"
                else '{"answer":"circle","abstain":false}',
            ),
        )

    async def exercise() -> None:
        config = Settings()
        adapter = Ollama(config, httpx.MockTransport(handle))
        runtime = Runtime(config, adapter)
        try:
            call = runtime.diagram(
                uuid4(),
                TRIAL,
                "core.generate" if fault == "scope" else "core.benchmark",
            )
            if fault == "cancel":
                with pytest.raises(asyncio.CancelledError):
                    await call
            elif code:
                with pytest.raises(Failure, match=code):
                    await call
            else:
                r = await call
                assert r.verdict == ("correct" if fault == "ok" else "invalid")
                if r.parsed:
                    empty = trials("development")[42]
                    wrong: Result = r.model_copy(
                        update={"trial": empty, "verdict": "wrong"}
                    )
                    assert cross_check(wrong) == "unexpected content"
                    assert compare(r, wrong) == (False, False)
            assert not runtime.slots.locked()
            assert len(sent) == int(
                fault in ("timeout", "cancel", "tag", "stale", "ok", "bad_json")
            )
        finally:
            await adapter.close()

    asyncio.run(exercise())


def test_smoke_gate_and_no_private_splits(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import vlm

    monkeypatch.setattr(vlm, "OUT", tmp_path)
    with pytest.raises(SystemExit, match="smoke"):
        vlm.run("development")
    with pytest.raises(KeyError):
        trials("validation")
    assert len(trials("development")) == 63


def test_concurrent_text_blocks_visual_request() -> None:
    async def exercise() -> None:
        config = Settings()
        adapter = Ollama(config)
        runtime = Runtime(config, adapter)
        try:
            async with runtime.slots:
                with pytest.raises(Failure, match="inference_busy"):
                    await runtime.diagram(uuid4(), TRIAL, "core.benchmark")
        finally:
            await adapter.close()

    asyncio.run(exercise())


def test_live_probe_is_separate_from_measured_images() -> None:
    (live,) = trials("live")
    uid = uuid4()
    image = live.prepare(uid)[1]
    assert image and all(
        image != t.prepare(uid)[1]
        for group in ("smoke", "development", "grounding")
        for t in trials(group)
    )
    with pytest.raises(ValidationError):
        Trial.model_validate(live.model_dump() | {"index": 1})


def test_configuration_drift_blocks_checkpoint_reuse(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import vlm

    monkeypatch.setattr(vlm, "OUT", tmp_path)
    (tmp_path / "smoke.complete").write_text("{}")
    with pytest.raises(SystemExit, match="configuration mismatch"):
        vlm.run("smoke")
    with pytest.raises(ValueError, match="configuration mismatch"):
        vlm.report()


def test_uncorrelated_result_rejected() -> None:
    from aegis.core.vlm import Installation

    class StaleProvider(Ollama):
        async def evaluate(self, uid: UUID, trial: Trial) -> Result:
            return Result(
                request_id=uuid4(),
                trial=trial,
                installation=Installation(
                    version="mock",
                    capabilities=["vision", "completion"],
                    resident=100,
                    vram=100,
                    conflict=False,
                ),
                image_sha256=None,
                raw="{}",
                parsed=None,
                verdict="invalid",
                reason="stop",
                warm=False,
                preprocess_ms=1,
                elapsed_ms=2,
                load_ms=None,
                prompt_ms=None,
                generation_ms=None,
                input_tokens=None,
                output_tokens=None,
                tokens_per_second=None,
            )

    async def exercise() -> None:
        config = Settings()
        adapter = StaleProvider(config)
        runtime = Runtime(config, adapter)
        try:
            with pytest.raises(Failure, match="stale_observation"):
                await runtime.diagram(uuid4(), TRIAL, "core.benchmark")
            assert not runtime.slots.locked()
        finally:
            await adapter.close()

    asyncio.run(exercise())
