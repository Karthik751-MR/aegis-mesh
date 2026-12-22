"""Local Fedora diagnostics. Only test-camera requests a stream."""

import argparse
import csv
import os
import platform
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

GPU = "nvidia-smi"
VIDEO = "v4l2-ctl"
CAMERA = "/dev/video0"
FIELDS = "name,driver_version,memory.total,memory.used,memory.free"
MODES = ("doctor", "test-gpu", "test-camera", "test-hardware")


class Status(StrEnum):
    OK = "Available"
    UNAVAILABLE = "Unavailable"
    DENIED = "Permission denied"
    HIDDEN = "Device hidden or inaccessible"
    MISSING = "Dependency missing"
    UNKNOWN = "Unverified"
    FAILED = "Diagnostic failure"


@dataclass(frozen=True)
class Result:
    status: Status
    detail: str = ""


def run(*args: str) -> Result:
    try:
        proc = subprocess.run(
            args,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=8,
            env={**os.environ, "LC_ALL": "C"},
        )
    except FileNotFoundError:
        return Result(Status.MISSING, args[0])
    except PermissionError:
        return Result(Status.DENIED, args[0])
    except subprocess.TimeoutExpired:
        return Result(Status.FAILED, "command timed out")
    except OSError as error:
        return Result(Status.FAILED, str(error))

    output = proc.stdout + proc.stderr
    if proc.returncode == 0:
        return Result(Status.OK, output)
    message = output.lower()
    if any(
        s in message
        for s in (
            "permission denied",
            "insufficient permissions",
            "operation not permitted",
        )
    ):
        return Result(Status.DENIED, args[0])
    if any(
        s in message
        for s in (
            "couldn't communicate",
            "cannot open device",
            "no such file",
            "no devices were found",
            "no such device",
        )
    ):
        return Result(Status.HIDDEN, "check host device visibility and driver access")
    if (
        "not supported" in message
        or "unsupported" in message
        or "device or resource busy" in message
    ):
        return Result(Status.UNAVAILABLE, "unsupported or busy device")
    return Result(Status.FAILED, f"{args[0]} exited {proc.returncode}")


def parse_gpu(output: str) -> Result:
    devices = []
    try:
        rows = csv.reader(
            output.strip().splitlines(), skipinitialspace=True, strict=True
        )
        header = [item.removesuffix(" [MiB]") for item in next(rows)]
        if header != FIELDS.split(","):
            raise ValueError
        for name, driver, total, used, free in rows:
            if not name.strip() or not re.fullmatch(r"\d+(?:\.\d+)+", driver):
                raise ValueError
            if any(
                value in ("N/A", "[N/A]", "[Not Supported]")
                for value in (total, used, free)
            ):
                return Result(
                    Status.UNAVAILABLE,
                    f"{name}, driver {driver}, VRAM counters unsupported",
                )
            if not all(
                re.fullmatch(r"\d+ MiB", value) for value in (total, used, free)
            ):
                raise ValueError
            size, allocated, available = (
                int(value.split()[0]) for value in (total, used, free)
            )
            if size <= 0 or max(allocated, available) > size:
                raise ValueError
            devices.append(
                f"{name}, driver {driver}, VRAM {total} total, {used} used, {free} free"
            )
    except (ValueError, StopIteration, csv.Error):
        return Result(Status.FAILED, "invalid GPU response")
    if not devices:
        return Result(Status.HIDDEN, "no GPU visible to nvidia-smi")
    return Result(Status.OK, " | ".join(devices))


def gpu() -> Result:
    result = run(GPU, f"--query-gpu={FIELDS}", "--format=csv")
    return parse_gpu(result.detail) if result.status == Status.OK else result


def formats(output: str) -> Result:
    sizes = list(
        dict.fromkeys(re.findall(r"Size: Discrete ([1-9]\d*x[1-9]\d*)\b", output))
    )
    if sizes:
        return Result(Status.OK, ", ".join(sizes))
    if "VIDIOC_ENUM_FMT" in output:
        return Result(Status.UNAVAILABLE, "no discrete capture sizes advertised")
    return Result(Status.FAILED, "invalid formats response")


def camera(capture: bool) -> dict[str, Result]:
    reason = (
        "capture prerequisites failed"
        if capture
        else "requires explicit make test-camera"
    )
    results = {"Stream": Result(Status.UNKNOWN, reason)}
    listing = run(VIDEO, "--list-devices")
    if listing.status != Status.OK:
        results["Video devices"] = listing
        return results
    nodes = re.findall(r"^\s*(/dev/video\d+)\s*$", listing.detail, re.M)
    if not nodes:
        status = (
            Status.HIDDEN
            if not listing.detail.strip() or "/dev/" in listing.detail
            else Status.FAILED
        )
        results["Video devices"] = Result(status, "no video nodes enumerated")
        return results
    results["Video devices"] = Result(Status.OK, ", ".join(nodes))
    if CAMERA not in nodes:
        results[CAMERA] = Result(Status.HIDDEN, "target not enumerated")
        return results
    query = run(VIDEO, "-d", CAMERA, "--list-formats-ext")
    modes = formats(query.detail) if query.status == Status.OK else query
    results[f"{CAMERA} resolutions"] = modes
    if capture and modes.status == Status.OK:
        print(f"Capturing three frames on {CAMERA} with immediate discard", flush=True)
        # v4l2-ctl discards buffers by default. Never specify an output destination.
        stream = run(
            VIDEO, "-d", CAMERA, "--get-fmt-video", "--stream-mmap", "--stream-count=3"
        )
        if stream.status == Status.OK:
            size = re.search(r"Width/Height\s*:\s*(\d+)/(\d+)", stream.detail)
            if size and stream.detail.count("<") == 3:
                stream = Result(Status.OK, f"3 frames discarded at {size[1]}x{size[2]}")
            else:
                stream = Result(
                    Status.FAILED, "could not confirm frame count and resolution"
                )
        results["Stream"] = stream
    return results


def environment() -> dict[str, Result]:
    results = {
        "OS": Result(Status.OK, platform.platform()),
        "Python": Result(Status.OK, f"{platform.python_version()} ({sys.executable})"),
        "Virtual environment": Result(
            Status.OK if sys.prefix != sys.base_prefix else Status.UNAVAILABLE,
            sys.prefix,
        ),
    }
    try:
        results["OS"] = Result(
            Status.OK, platform.freedesktop_os_release()["PRETTY_NAME"]
        )
        cpu = Path("/proc/cpuinfo").read_text()
        model = re.search(r"^model name\s*:\s*(.+)", cpu, re.M)
        results["CPU"] = Result(
            Status.OK,
            f"{model[1] if model else platform.machine()}, {os.cpu_count()} logical CPUs",
        )
    except OSError:
        results["CPU"] = Result(Status.UNKNOWN, platform.machine())
    try:
        memory = dict(
            re.findall(
                r"^(MemTotal|MemAvailable):\s+(\d+) kB",
                Path("/proc/meminfo").read_text(),
                re.M,
            )
        )
        results["RAM"] = Result(
            Status.OK,
            f"{int(memory['MemTotal']) / 2**20:.2f} GiB total, {int(memory['MemAvailable']) / 2**20:.2f} GiB available",
        )
    except (OSError, KeyError):
        results["RAM"] = Result(Status.UNKNOWN, "Linux memory counters unavailable")
    try:
        disk = shutil.disk_usage(".")
        results["Workspace disk"] = Result(
            Status.OK,
            f"{disk.free / 2**30:.2f} GiB free of {disk.total / 2**30:.2f} GiB",
        )
    except OSError as error:
        results["Workspace disk"] = Result(Status.FAILED, str(error))
    return results


def utility(tool: str) -> Result:
    path = shutil.which(tool)
    return Result(Status.OK, path) if path else Result(Status.MISSING)


def diagnose(mode: str) -> int:
    results = environment() if mode == "doctor" else {}
    passed = True
    if mode != "test-camera":
        results[GPU] = utility(GPU)
        device = gpu()
        results["NVIDIA communication and VRAM"] = device
        passed = device.status == Status.OK
        results["CUDA computation"] = Result(Status.UNKNOWN, "no compute workload run")
    if mode != "test-gpu":
        results[VIDEO] = utility(VIDEO)
        video = camera(mode == "test-camera")
        results.update(video)
        if mode == "test-camera":
            passed = video["Stream"].status == Status.OK
        else:
            passed = passed and all(
                value.status == Status.OK
                for key, value in video.items()
                if key != "Stream"
            )
    for label, result in results.items():
        detail = f" — {result.detail}" if result.detail else ""
        print(f"{label}: {result.status}{detail}")
    return int(mode != "doctor" and not passed)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=MODES)
    sys.exit(diagnose(parser.parse_args().mode))
