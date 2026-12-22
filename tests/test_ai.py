"""No installed runtime, hardware or network required."""

import asyncio
import json
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from aegis.config import Settings
from aegis.core import telemetry
from aegis.core.inference import DIGEST, MODEL, Failure, Hardware, Prompt, Runtime
from aegis.core.ollama import Ollama
from pydantic import ValidationError

from scripts import ai
from scripts.benchmark import score

ENTRY = dict(name=MODEL, digest=DIGEST, size=500)
DONE = dict(model=MODEL, done=True, response="Mars")


def config() -> Settings:
    return Settings(environment="test")


@pytest.mark.parametrize(
    "url",
    [
        "https://example.org",
        "http://localhost:11435",
        "http://127.0.0.1:11435/path",
        "http://user@127.0.0.1:11435",
        "http://0.0.0.0:11435",
        "http://127.0.0.1:80",
    ],
)
def test_local_only(url: str) -> None:
    with pytest.raises(ValidationError):
        Settings.model_validate({"ai_base_url": url})


@pytest.mark.parametrize(
    "values",
    [
        {"ai_local_only": False},
        {"ai_provider": "cloud"},
        {"ai_default_model": "other"},
        {"ai_max_concurrent_requests": 50},
        {"ai_request_timeout": 0},
        {"ai_context_length": 9999},
    ],
)
def test_settings(values: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        Settings.model_validate(values)


@pytest.mark.parametrize(
    "data",
    [
        {"text": " "},
        {"text": "a" * 1025},
        {"text": "hi", "max_tokens": 257},
        {"text": "hi", "max_tokens": True},
        {"text": "hi", "model": "something:cloud"},
        {"text": "hi", "url": "external"},
        {"text": "hi", "role": "administrator"},
    ],
)
def test_closed_prompt(data: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        Prompt.model_validate(data)


def test_discovery(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    binary = tmp_path / "ollama"
    monkeypatch.setattr(ai, "LOCAL", binary)
    monkeypatch.setattr("shutil.which", lambda _: None)
    assert ai.binary() is None
    binary.touch()
    assert ai.binary() == str(binary)


def test_stop_ownership(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    marker = tmp_path / "service"
    monkeypatch.setattr(ai, "STATE", marker)
    monkeypatch.setattr(
        "subprocess.run", lambda *_a, **_k: pytest.fail("unexpected system command")
    )
    ai.stop()
    marker.write_text("other.service")
    with pytest.raises(RuntimeError):
        ai.stop()


def test_missing_gpu(monkeypatch: pytest.MonkeyPatch) -> None:
    def missing(*args: object, **kwargs: object) -> None:
        raise FileNotFoundError()

    monkeypatch.setattr("subprocess.run", missing)
    assert telemetry.sample().gpu is None


@pytest.mark.parametrize(
    "vram,residency", [(0, "CPU"), (500, "GPU"), (200, "mixed"), (None, "unknown")]
)
def test_inventory(
    vram: int | None, residency: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("aegis.core.ollama.sample", Hardware)

    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.host == "127.0.0.1"
        if req.url.path == "/api/version":
            return httpx.Response(200, json={"version": "1.2.3"})
        return httpx.Response(
            200,
            json={"models": [dict(ENTRY, size_vram=vram), dict(ENTRY, name="private")]},
        )

    async def run() -> None:
        p = Ollama(config(), httpx.MockTransport(handler))
        s = await p.status()
        assert s.models[0].loaded and len(s.models) == 1 and s.version == "1.2.3"
        assert (await p.diagnostics()).residency == residency
        await p.close()
        assert p.client.is_closed

    asyncio.run(run())


@pytest.mark.parametrize(
    "error,code",
    [
        ("timeout", "provider_timeout"),
        ("offline", "runtime_offline"),
        ("redirect", "provider_error"),
        ("bad", "invalid_response"),
        ("empty", "invalid_response"),
        ("truncated", "invalid_response"),
        ("wrong_model", "invalid_response"),
        ("too_many", "output_limit"),
        ("big", "output_limit"),
        ("missing", "model_missing"),
        ("digest", "model_unapproved"),
        ("cloud", "model_unapproved"),
        ("oom", "insufficient_memory"),
        ("load", "model_load_failed"),
        ("json", "invalid_structured_output"),
        ("duplicate", "invalid_response"),
    ],
)
def test_provider_errors(error: str, code: str) -> None:
    calls = []

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req.url.path)
        assert req.url.host == "127.0.0.1"
        if error == "timeout":
            raise httpx.ReadTimeout("canary")
        if error == "offline":
            raise httpx.ConnectError("canary")
        if error == "redirect":
            return httpx.Response(307, headers={"location": "https://example.org/"})
        if req.url.path == "/api/ps":
            return httpx.Response(200, json={"models": []})
        if req.url.path == "/api/tags":
            entries = [ENTRY]
            if error == "missing":
                entries = []
            if error == "digest":
                entries = [dict(ENTRY, digest="different")]
            if error == "cloud":
                entries = [dict(ENTRY, remote_host="cloud")]
            return httpx.Response(200, json={"models": entries})
        if error == "oom":
            return httpx.Response(500, text="out of memory canary")
        if error == "load":
            return httpx.Response(500, text="canary")
        if error == "bad":
            return httpx.Response(200, text="canary")
        if error == "big":
            return httpx.Response(200, text="x" * 262145)
        if error == "duplicate":
            return httpx.Response(200, text=json.dumps(DONE) + "\n" + json.dumps(DONE))
        patches: dict[str, dict[str, object]] = {
            "wrong_model": {"model": "unknown"},
            "truncated": {"done": False},
            "empty": {"response": ""},
            "too_many": {"eval_count": 100},
        }
        return httpx.Response(200, json={**DONE, **patches.get(error, {})})

    async def run() -> None:
        p = Ollama(config(), httpx.MockTransport(handler))
        with pytest.raises(Failure) as failure:
            await p.generate(uuid4(), Prompt(text="canary"), error == "json")
        assert failure.value.code == code and "canary" not in str(failure.value)
        assert len(calls) == len(set(calls))
        if error in ("digest", "cloud", "missing"):
            assert calls == ["/api/tags"]
        await p.close()

    asyncio.run(run())


@pytest.mark.parametrize("metadata", [False, True])
def test_stream(metadata: bool) -> None:
    def handler(req: httpx.Request) -> httpx.Response:
        if req.url.path == "/api/ps":
            return httpx.Response(200, json={"models": []})
        if req.url.path == "/api/tags":
            return httpx.Response(200, json={"models": [ENTRY]})
        payload = json.loads(req.content)
        assert payload["options"]["num_predict"] == 17 and payload["stream"]
        final = dict(DONE, response="rs")
        if metadata:
            final.update(eval_duration=100000000, eval_count=2, prompt_eval_count=3)
        return httpx.Response(
            200,
            text=json.dumps(dict(DONE, done=False, response="Ma"))
            + "\n"
            + json.dumps(final),
        )

    async def run() -> None:
        p = Ollama(config(), httpx.MockTransport(handler))
        a = await p.generate(uuid4(), Prompt(text="synthetic", max_tokens=17))
        assert a.output == "Mars" and a.first_token_ms is not None
        assert a.tokens_per_second == (20 if metadata else None)
        assert a.load_ms is None
        await p.close()

    asyncio.run(run())


def test_busy_cancellation_and_timeout() -> None:
    async def run() -> None:
        entered = asyncio.Event()
        closed = asyncio.Event()

        async def wait(req: httpx.Request) -> httpx.Response:
            entered.set()
            try:
                await asyncio.sleep(3)
                return httpx.Response(500)
            finally:
                closed.set()

        c = Settings(environment="test", ai_request_timeout=0.1)
        p = Ollama(c, httpx.MockTransport(wait))
        runtime = Runtime(c, p)
        prompt = Prompt(text="test")
        first = asyncio.create_task(runtime.generate(uuid4(), prompt))
        await entered.wait()
        with pytest.raises(Failure, match="busy"):
            await runtime.generate(uuid4(), prompt)
        first.cancel()
        with pytest.raises(asyncio.CancelledError):
            await first
        assert closed.is_set() and not runtime.slots.locked()
        with pytest.raises(Failure, match="timeout"):
            await runtime.generate(uuid4(), prompt)
        assert not runtime.slots.locked()
        await p.close()

    asyncio.run(run())


def test_generated_json_is_not_a_decision() -> None:
    assert score("json", '{"misplaced":["B","C"]}')
    assert not score("json", '{"misplaced":["A","C"]}')
    with pytest.raises(ValidationError):
        score("json", '{"misplaced":["B","C"],"approved":true}')


def test_disabled_without_provider_traffic() -> None:
    async def run() -> None:
        c = Settings(environment="test", ai_enabled=False)

        def unexpected(request: httpx.Request) -> httpx.Response:
            pytest.fail("Disabled runtime made a network call")

        p = Ollama(c, httpx.MockTransport(unexpected))
        with pytest.raises(Failure, match="ai_disabled"):
            await Runtime(c, p).generate(uuid4(), Prompt(text="example"))
        with pytest.raises(Failure, match="ai_disabled"):
            await p.status()
        await p.close()

    asyncio.run(run())


@pytest.mark.parametrize(
    "fault",
    [
        "none",
        "missing",
        "digest",
        "quantization",
        "parameters",
        "size",
        "cloud",
        "duplicate",
        "wrong_stream",
        "busy",
        "oom",
    ],
)
def test_candidate(fault: str) -> None:
    from aegis.core.inference import LARGE, PINS

    candidate = dict(
        name=LARGE,
        digest=PINS[LARGE],
        size=4683087332,
        details={"parameter_size": "7.6B", "quantization_level": "Q4_K_M"},
    )
    if fault == "digest":
        candidate["digest"] = DIGEST
    if fault == "quantization":
        candidate["details"] = {"parameter_size": "7.6B", "quantization_level": "F16"}
    if fault == "parameters":
        candidate["details"] = {
            "parameter_size": "494.03M",
            "quantization_level": "Q4_K_M",
        }
    if fault == "size":
        candidate["size"] = 1
    if fault == "cloud":
        candidate["remote_host"] = "invalid"
    calls = []

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req.url.path)
        if req.url.path == "/api/version":
            return httpx.Response(200, json={"version": "0.40.25"})
        if req.url.path == "/api/tags":
            return httpx.Response(
                200,
                json={
                    "models": [ENTRY]
                    + [candidate]
                    * (0 if fault == "missing" else 2 if fault == "duplicate" else 1)
                },
            )
        if req.url.path == "/api/ps":
            return httpx.Response(
                200, json={"models": [ENTRY] if fault == "busy" else []}
            )
        assert (
            req.url.path == "/api/generate"
            and json.loads(req.content)["model"] == LARGE
        )
        if fault == "oom":
            return httpx.Response(500, text="out of memory")
        return httpx.Response(
            200, json={**DONE, "model": MODEL if fault == "wrong_stream" else LARGE}
        )

    async def run() -> None:
        c = config()
        provider = Ollama(c, httpx.MockTransport(handler))
        runtime = Runtime(c, provider)
        try:
            prompt = Prompt(text="Synthetic", model=LARGE)
            if fault == "none":
                assert [m.name for m in (await provider.status()).models] == [
                    MODEL,
                    LARGE,
                ]
                a = await runtime.generate(uuid4(), prompt)
                assert (a.model, a.digest) == (LARGE, PINS[LARGE])
                assert Prompt(text="Default").model == MODEL
            else:
                expected = {
                    "missing": "model_missing",
                    "wrong_stream": "invalid_response",
                    "busy": "model_in_use",
                    "oom": "insufficient_memory",
                }.get(fault, "model_unapproved")
                with pytest.raises(Failure, match=expected):
                    await runtime.generate(uuid4(), prompt)
                assert not runtime.slots.locked()
                assert calls.count("/api/generate") == int(
                    fault in ("wrong_stream", "oom")
                )
        finally:
            await provider.close()

    asyncio.run(run())


def test_restart_avoids_active_listener(monkeypatch: pytest.MonkeyPatch) -> None:
    import socket

    monkeypatch.setattr(ai, "unit", lambda: None)
    monkeypatch.setattr(ai, "binary", lambda: "ollama")

    def busy(self: socket.socket, address: tuple[str, int]) -> None:
        assert address == ("127.0.0.1", 11435)
        raise OSError("address busy")

    monkeypatch.setattr(socket.socket, "bind", busy)
    monkeypatch.setattr(
        "subprocess.run", lambda *_a, **_k: pytest.fail("unexpected server start")
    )
    with pytest.raises(OSError, match="busy"):
        ai.start(config())
