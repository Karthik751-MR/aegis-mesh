"""Optional, host-wide counters. No process lists or device capture."""

import subprocess
from pathlib import Path
from time import sleep

from .inference import Hardware


def cpu() -> tuple[int, int]:
    values = list(map(int, Path("/proc/stat").read_text().splitlines()[0].split()[1:9]))
    return sum(values), values[3] + values[4]


def sample() -> Hardware:
    ram = None
    utilization = None
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                ram = int(line.split()[1]) // 1024
        start, idle = cpu()
        sleep(0.05)
        end, rest = cpu()
        if end > start:
            utilization = round(100 * (1 - (rest - idle) / (end - start)), 2)
    except (OSError, ValueError, IndexError):
        pass
    base = Hardware(cpu_percent=utilization, ram_available_mib=ram)
    try:
        result = subprocess.run(
            [
                "nvidia-smi",
                "--query-gpu=name,driver_version,memory.total,memory.used,memory.free,utilization.gpu",
                "--format=csv,noheader,nounits",
            ],
            capture_output=True,
            text=True,
            timeout=2,
            check=True,
        )
        gpu, driver, total, used, free, load = result.stdout.splitlines()[0].split(", ")
        return Hardware(
            **base.model_dump(exclude_none=True),
            gpu=gpu,
            driver=driver,
            total_mib=int(total),
            used_mib=int(used),
            free_mib=int(free),
            gpu_percent=int(load) if load.isdigit() else None,
        )
    except (OSError, subprocess.SubprocessError, IndexError, ValueError):
        return base
