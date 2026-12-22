"""Supervise both local development process groups on Fedora."""

import os
import signal
import subprocess
import time
from types import FrameType

stopping = False


def stop(signum: int, frame: FrameType | None) -> None:
    global stopping
    stopping = True


def main() -> int:
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    jobs: list[subprocess.Popen[bytes]] = []
    try:
        for target in ("backend", "frontend"):
            jobs.append(subprocess.Popen(["make", target], start_new_session=True))
        while not stopping:
            if any(job.poll() is not None for job in jobs):
                return 1
            time.sleep(0.15)
        return 0
    finally:
        for job in jobs:
            try:
                os.killpg(job.pid, signal.SIGTERM)
            except ProcessLookupError:
                continue
        for job in jobs:
            try:
                job.wait(timeout=5)
            except subprocess.TimeoutExpired:
                os.killpg(job.pid, signal.SIGKILL)
                job.wait()


if __name__ == "__main__":
    raise SystemExit(main())
