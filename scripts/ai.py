"""Fedora developer lifecycle for a private, transient user service."""

import asyncio
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from uuid import uuid4

from aegis.config import Settings
from aegis.core.inference import Failure

from scripts import hardware

ROOT = Path(__file__).resolve().parents[1] / ".aegis" / "ai"
LOCAL = ROOT / "runtime/bin/ollama"
STATE = ROOT / "service"
ADDRESS = "http://127.0.0.1:11435"


def binary() -> str | None:
    return str(LOCAL) if LOCAL.is_file() else shutil.which("ollama")


def unit() -> str | None:
    if not STATE.is_file():
        return None
    value = STATE.read_text().strip()
    if not re.fullmatch(r"aegis-ollama-[0-9a-f]{32}", value):
        raise RuntimeError("Invalid managed service record")
    props = subprocess.run(
        [
            "systemctl",
            "--user",
            "show",
            value + ".service",
            "--property=Description",
            "--value",
        ],
        capture_output=True,
        text=True,
        timeout=5,
    )
    if props.returncode or props.stdout.strip() != f"Aegis Mesh {ROOT} {value}":
        return None
    return value


def stop() -> None:
    value = unit()
    if not value:
        print("No project-owned service found")
        return
    subprocess.run(
        ["systemctl", "--user", "stop", value + ".service"], check=True, timeout=30
    )
    print("Stopped project Ollama")


def start(config: Settings) -> None:
    import socket

    if config.ai_base_url != ADDRESS or not config.ai_enabled:
        raise RuntimeError("Managed start requires enabled port 11435")
    exe = binary()
    if not exe:
        raise RuntimeError("Install Ollama first")
    ROOT.mkdir(parents=True, exist_ok=True)
    if unit():
        print("Project service already started")
        return
    with socket.socket() as sock:
        # Match the Linux server binding when old connections remain in TIME_WAIT.
        if sys.platform.startswith("linux"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("127.0.0.1", 11435))
        sock.listen(1)
    name = "aegis-ollama-" + uuid4().hex
    (ROOT / "home").mkdir(exist_ok=True, mode=0o700)
    (ROOT / "models").mkdir(exist_ok=True, mode=0o700)
    cmd = [
        "systemd-run",
        "--user",
        "--collect",
        "--unit=" + name,
        "--description=Aegis Mesh " + str(ROOT) + " " + name,
        "--property=StandardOutput=null",
        "--property=StandardError=null",
        "/usr/bin/env",
        "-i",
        "PATH=/usr/local/bin:/usr/bin:/bin",
        "HOME=" + str(ROOT / "home"),
        "OLLAMA_HOST=127.0.0.1:11435",
        "OLLAMA_NO_CLOUD=1",
        "OLLAMA_NOPRUNE=1",
        "OLLAMA_NUM_PARALLEL=1",
        "OLLAMA_MAX_LOADED_MODELS=1",
        "OLLAMA_MODELS=" + str(ROOT / "models"),
        "OLLAMA_CONTEXT_LENGTH=" + str(config.ai_context_length),
        exe,
        "serve",
    ]
    subprocess.run(cmd, check=True, timeout=10)
    STATE.write_text(name)
    import httpx

    with httpx.Client(trust_env=False, timeout=1) as client:
        for _ in range(40):
            try:
                if (
                    client.get(ADDRESS + "/api/version").status_code == 200
                    and unit() == name
                ):
                    print("Project Ollama ready on", ADDRESS)
                    return
            except httpx.HTTPError:
                pass
            time.sleep(0.25)
    raise RuntimeError("Service did not become ready")


async def inspect_runtime(config: Settings, action: str) -> None:
    from aegis.core.ollama import Ollama

    if not config.ai_enabled:
        raise RuntimeError("Inference disabled")
    provider = Ollama(config)
    try:
        async with asyncio.timeout(10):
            status = await provider.status()
            if action == "ai-models":
                print([m.model_dump() for m in status.models])
            else:
                print(status.model_dump_json())
                print((await provider.diagnostics()).model_dump_json())
    finally:
        await provider.close()


def main(action: str) -> None:
    if action == "ai-stop":
        stop()
        return
    config = Settings()
    if action == "ai-doctor":
        for k, v in hardware.environment().items():
            print(k, v.status, v.detail)
        print("GPU", hardware.gpu())
        print("Ollama", binary() or "missing")
        print("Managed model directory", (ROOT / "models").is_dir())
        if binary():
            subprocess.run(
                [str(binary()), "--version"],
                env={
                    **os.environ,
                    "OLLAMA_HOST": config.ai_base_url,
                    "HOME": str(ROOT / "home"),
                    "OLLAMA_NO_CLOUD": "1",
                },
                timeout=8,
                check=True,
            )
    elif action == "ai-start":
        start(config)
    elif action in ("ai-status", "ai-models"):
        asyncio.run(inspect_runtime(config, action))
    elif action in ("ai-smoke", "ai-benchmark"):
        from scripts.benchmark import run

        run(config, action == "ai-smoke")
    else:
        raise ValueError()


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Failure as error:
        sys.exit(error.code)
    except (OSError, subprocess.SubprocessError, ValueError, RuntimeError) as exc:
        sys.exit(
            str(exc)
            if isinstance(exc, RuntimeError)
            else "Local runtime command failed. Check host access, settings and service state."
        )
