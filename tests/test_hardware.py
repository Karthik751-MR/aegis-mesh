"""Synthetic diagnostics only. Never open a device."""

import shutil
import subprocess
from unittest.mock import patch

import pytest

from scripts import hardware as hw
from scripts.hardware import Result, Status

HEADER = (
    "name, driver_version, memory.total [MiB], memory.used [MiB], memory.free [MiB]\n"
)
GPU = HEADER + "Example GPU, 555.12, 4096 MiB, 100 MiB, 3700 MiB\n"
LIST = Result(Status.OK, "Example Camera:\n\t/dev/video0\n\t/dev/video1\n")
MODES = Result(
    Status.OK, "Size: Discrete 640x480\nSize: Discrete 320x240\nSize: Discrete 640x480"
)


def test_gpu_csv() -> None:
    assert hw.parse_gpu(GPU) == Result(
        Status.OK,
        "Example GPU, driver 555.12, VRAM 4096 MiB total, 100 MiB used, 3700 MiB free",
    )


@pytest.mark.parametrize(
    ("data", "status"),
    [
        ("", Status.FAILED),
        (HEADER, Status.HIDDEN),
        (HEADER + "broken", Status.FAILED),
        (GPU.replace("3700", "5000"), Status.FAILED),
        (GPU.replace("3700 MiB", "[Not Supported]"), Status.UNAVAILABLE),
    ],
)
def test_gpu_errors(data: str, status: Status) -> None:
    assert hw.parse_gpu(data).status == status


@pytest.mark.parametrize(
    ("error", "status"),
    [
        (FileNotFoundError(), Status.MISSING),
        (PermissionError(), Status.DENIED),
        (subprocess.TimeoutExpired("probe", 8), Status.FAILED),
        (OSError("failed"), Status.FAILED),
    ],
)
def test_launch_failure(error: Exception, status: Status) -> None:
    with patch.object(subprocess, "run", side_effect=error) as run:
        assert hw.gpu().status == status
        assert run.call_args.kwargs["timeout"] == 8


@pytest.mark.parametrize(
    ("stderr", "status"),
    [
        ("Cannot open device: Permission denied", Status.DENIED),
        ("No devices were found", Status.HIDDEN),
        ("couldn't communicate with the NVIDIA driver", Status.HIDDEN),
        ("Operation not supported", Status.UNAVAILABLE),
        ("other error", Status.FAILED),
    ],
)
def test_command_failure(stderr: str, status: Status) -> None:
    with patch.object(
        subprocess, "run", return_value=subprocess.CompletedProcess([], 1, "", stderr)
    ):
        assert hw.gpu().status == status


@pytest.mark.parametrize(
    ("listing", "status"),
    [
        ("", Status.HIDDEN),
        ("bad response", Status.FAILED),
        ("/dev/video1", Status.HIDDEN),
    ],
)
def test_no_target(listing: str, status: Status) -> None:
    with patch.object(hw, "run", return_value=Result(Status.OK, listing)) as run:
        results = hw.camera(True)
        assert results.get(hw.CAMERA, results["Video devices"]).status == status
        run.assert_called_once_with(hw.VIDEO, "--list-devices")


def test_formats() -> None:
    assert hw.formats(MODES.detail) == Result(Status.OK, "640x480, 320x240")
    assert hw.formats("invalid").status == Status.FAILED
    assert hw.formats("ioctl: VIDIOC_ENUM_FMT").status == Status.UNAVAILABLE


@pytest.mark.parametrize("mode", ["doctor", "test-hardware"])
def test_metadata_only(mode: str, capsys: pytest.CaptureFixture[str]) -> None:
    with patch.object(
        hw, "run", side_effect=[Result(Status.OK, GPU), LIST, MODES]
    ) as run:
        assert hw.diagnose(mode) == 0
        assert all("--stream" not in str(call) for call in run.call_args_list)
        assert "CUDA computation: Unverified" in capsys.readouterr().out


@pytest.mark.parametrize(("progress", "exit_code"), [("<<<", 0), ("<<", 1)])
def test_explicit_stream(
    progress: str, exit_code: int, capsys: pytest.CaptureFixture[str]
) -> None:
    stream = Result(Status.OK, f"Width/Height  : 640/480\n{progress}")
    with patch.object(hw, "run", side_effect=[LIST, MODES, stream]) as run:
        assert hw.diagnose("test-camera") == exit_code
        run.assert_called_with(
            "v4l2-ctl",
            "-d",
            "/dev/video0",
            "--get-fmt-video",
            "--stream-mmap",
            "--stream-count=3",
        )
        if not exit_code:
            assert "3 frames discarded at 640x480" in capsys.readouterr().out


def test_cpu_only(capsys: pytest.CaptureFixture[str]) -> None:
    with (
        patch.object(shutil, "which", return_value=None),
        patch.object(subprocess, "run", side_effect=FileNotFoundError),
    ):
        assert hw.diagnose("doctor") == 0
        assert hw.diagnose("test-gpu") == 1
        assert hw.diagnose("test-hardware") == 1
        output = capsys.readouterr().out
        assert "CPU:" in output and "Dependency missing" in output
