# Observed environment and open risks
The initially empty working directory had no Git repository, manifests, source, existing instructions or documentation. Git was initialized locally on main. The developer uses Fedora Linux 45 x86-64 as the primary platform. These readings reflect the sandbox view of the laptop. Hosting location and resource quotas were not established.

- Intel i7-12700H, 14 cores and 20 logical CPUs visible, 15 GiB RAM with about 6.7 GiB available and 193 GiB free on the workspace filesystem at inspection.
- Intel Iris Xe and NVIDIA RTX 4060 Mobile enumerated. nvidia-smi could not communicate with the driver. No verified CUDA, VRAM, inference capacity or camera device. No /dev/video devices visible.
- Python 3.15.2 default, pyenv also lists 3.10 through 3.14 including 3.12.14. Node 24.20.0, npm 11.19.0, pnpm 12.3.4 and Git 2.56.1 observed. VS Code and Tesseract commands found. Docker, psql, uv and Ollama were absent from PATH. Podman failed on a read-only runtime directory.

There is no inference runtime, model, dataset, benchmark, production security assessment or Windows verification. Camera tests need borrowed or existing hardware. Synthetic replay cannot establish live accuracy. Marker visibility, user consent, filesystem safety and bounded search constrain coverage. One demonstration may underspecify intent. Ask for counterexamples instead of assuming generality. See [early experiments](RESEARCH_EVALUATION.md).

## Phase 1 diagnostics
The PCI driver in use is nvidia. The kernel lists nvidia, nvidia_modeset, nvidia_drm and nvidia_uvm. /proc/driver/nvidia/version reports 620.85.02. The sandbox has no /dev/nvidia0 or /dev/nvidiactl. The nvidia-smi query failed, so neither total nor free VRAM is verified. Two sysfs video entries name a USB2.0 HD UVC webcam but corresponding /dev/video nodes are absent. This suggests device isolation. Host-level operation remains untested. No driver, CUDA, SELinux or device change was made.

The combined supervisor and Makefile target Fedora/POSIX. Windows and other browsers remain unverified. Development requires free ports 5173 and 8000. Playwright uses 5174 and 18001. The Starlette TestClient emits an HTTPX deprecation warning. Review its transport before future framework upgrades. Browser storage is required for persistent themes. The local shell has no authentication and is unsuitable for network exposure.
