# Observed environment and open risks
The initially empty working directory had no Git repository, manifests, source, existing instructions or documentation. Git was initialized locally on main. The developer uses Fedora Linux 45 x86-64 as the primary platform. These readings reflect the sandbox view of the laptop. Hosting location and resource quotas were not established.

- Intel i7-12700H, 14 cores and 20 logical CPUs visible, 15 GiB RAM with about 6.7 GiB available and 193 GiB free on the workspace filesystem at inspection.
- Intel Iris Xe and NVIDIA RTX 4060 Mobile enumerated. nvidia-smi could not communicate with the driver. No verified CUDA, VRAM, inference capacity or camera device. No /dev/video devices visible.
- Python 3.15.2 default, pyenv also lists 3.10 through 3.14 including 3.12.14. Node 24.20.0, npm 11.19.0, pnpm 12.3.4 and Git 2.56.1 observed. VS Code and Tesseract commands found. Docker, psql, uv and Ollama were absent from PATH. Podman failed on a read-only runtime directory.

There is no inference runtime, model, dataset, benchmark, production security assessment or Windows verification. Live camera tests require fresh consent. Synthetic replay cannot establish live accuracy. Marker visibility, user consent, filesystem safety and bounded search constrain coverage. One demonstration may underspecify intent. Ask for counterexamples instead of assuming generality. See [early experiments](RESEARCH_EVALUATION.md).

## Phase 1 diagnostics
The PCI driver in use is nvidia. The kernel lists nvidia, nvidia_modeset, nvidia_drm and nvidia_uvm. /proc/driver/nvidia/version reports 620.85.02. The sandbox has no /dev/nvidia0 or /dev/nvidiactl. The nvidia-smi query failed, so neither total nor free VRAM was verified in that sandbox. Two sysfs video entries name a USB2.0 HD UVC webcam but corresponding /dev/video nodes are absent. This suggests device isolation. Host-level operation was untested at that checkpoint. No driver, CUDA, SELinux or device change was made.

The combined supervisor and Makefile target Fedora/POSIX. Windows and other browsers remain unverified. Development requires free ports 5173 and 8000. Playwright uses 5174 and 18001. The Starlette TestClient emits an HTTPX deprecation warning. Review its transport before future framework upgrades. Browser storage is required for persistent themes. The local shell has no authentication and is unsuitable for network exposure.

## Pre-Phase 2 update · 2026-12-22
[Approved host checks](PROGRESS.md) verified GPU communication, VRAM and one short webcam stream. The sandbox still cannot access those devices. Memory readings are snapshots and do not establish model capacity. CUDA driver support alone cannot verify computation. No workload, sustained capture, frame quality, measured frame rate or inference accuracy was tested. The camera probe targets /dev/video0 and discrete sizes only. Device numbering can change. Other nodes may carry metadata. Check enumeration before consenting to capture.

## Phase 2A
Rootless Podman requires approved host execution in this sandbox. The local image tag tracks major 17. Only Fedora with the managed 17.12 instance was tested. External server configuration, production TLS, full backup restoration, Windows, load and failover remain unverified. Readiness checks migration head and readable columns. Run integration tests for schema drift. No password storage, access enforcement, review service, retention automation or execution exists. Owner filters depend on trusted internal callers. The draft import subset cannot guarantee free text contains no sensitive information. Use synthetic data only.

## Phase 2B
Local account authentication supersedes earlier unauthenticated shell limitations. Email verification, password recovery, MFA, breached-password screening, advanced policy, consent and enterprise audit remain deferred. The service targets one trusted local worker. Throttles reset on process restart. The proxy shares a source limit, and local services on the same host share cookie scope across ports. Background refresh is periodic. Browser-visible revocation can lag server enforcement. Rotation, isolation and browser checks do not establish production security. Internet deployment, external TLS, privileged operator procedures on real data and independent security assessment are unverified.

## Phase 2C
[Core governance](GOVERNANCE.md) supersedes the earlier deferred consent and policy work. Local policy edits control availability and resource ceilings only. Reviewer assignment uses the first eligible independent UUID. No queue balancing, notifications, reassignment, team grants or sharing. Only private review receipts have internal single-use consumption. Observation choices cannot activate devices. Revocation was checked with a session test double. No physical stop latency was measured.

Expiry and invalidation are recorded lazily on access. The UI can lag server state. Pagination uses offsets and can shift under concurrent writes. The trusted runtime can insert audit rows and a privileged database operator can alter them. No external attestation, archival storage, governance retention job or production security assessment. Screenshot review was excluded. Browser checks cover DOM, interaction and layout.

## Phase 03A
[Local inference](AI_RUNTIME.md) supersedes the earlier absence of a model. Only one small, pinned text model was verified on Fedora. Its [benchmark](AI_BENCHMARKS.md) failed seven of ten strict task checks, including both schema-valid JSON answers. The first 45-second smoke attempt timed out. First text approximates token latency. GPU metrics are host-wide snapshots, and RAM readings include other processes. CPU-only execution and direct CUDA application testing were not measured.

Concurrency limits are per worker. Local services and the OS account remain trusted. Browser cancellation closes the upstream stream when detected. Runtime cleanup and memory release can lag. No external inference, automatic download, tool invocation, document processing, embedding, persistent semantic memory or orchestration is supported. Placement and counters are advisory. The managed user service is Fedora-specific and needs a working user bus.

## Phase 03B.1
[Development results](BENCHMARK_BASELINE.md) cover one English synthetic dataset, one pinned model and one workstation. Strict formatting and short answer codes introduce bias. Free explanations await human review. No validation or final inference, external calibration, vision, hybrid system or production recovery measurement. Family labels cannot guarantee absence of conceptual overlap. The public repository cannot restore the private split. Checkpoints assume a trusted OS account, one API worker and local storage. A crash before replacement can lose the current generation. No automatic retention, tamper evidence or Windows CLI locking support. Hardware sampling is available for explicit host runs only.

## Phase 03B.2A

[Configuration results](BENCHMARK_EXPERIMENTS.md) are single-pass development evidence. Off-the-shelf schema guidance can still repeat IDs, emit illegal actions or exhaust the budget. E failed every permission and board case and every required abstention. No result permits autonomous execution. Provider counters and diagnostic tags cannot identify internal reasoning. The plain and constrained runs differ in cold starts. A fresh checkout needs a new local baseline for dashboard replication. The real protocol targets the pinned Ollama release. No direct CUDA, CPU-only or Windows measurements were added.

## Phase 03B.2B

Only two pinned text models on one provider were tested. The larger model passed all format checks but failed every permission task and nine boards. Its six ambiguity responses were all abstentions. The [paired estimates](MODEL_COMPARISON.md) are development-only and sensitive to repeated templates, fixed execution order and different cold starts. CPU-only 7B performance, forced offload, other drivers, Windows and mid-generation host outage recovery remain unmeasured. GPU telemetry samples the whole host. Model availability can change after a check. The single managed runner relies on idle expiry and trusted local administration. No automatic promotion, routing or execution.

## Phase 03B.4A

Verification is conditional on synthetic evidence. No perception, resource binding, real checkpoint validation, execution, automatic reconciliation, generalized planning or outcome monitoring exists. The schema supports one target vacancy, discrete orientations, immutable completed prefixes and independent operations. Schedule repair has no minimum-edit guarantee. Search memory is budgeted by state count and conservative per-state reservation. Weighted costs compare represented candidates only. HTTP worker limits apply per process. The offline replay needs the private F checkpoint. Results cover only 15 development boards and cannot establish reliable interpretation, permission understanding or real-world recovery.

## Phase 03B.4B

The playground requires an authenticated local server and database even offline. Browser history is session-local and bounded. The board UI offers binary turns and up to 16 tiles. Explicit graph search, vacancy and uncertain boards use deterministic analysis only. Workflow presets end at Core's 32-operation bound. Partial and conflicting evidence requires manual simulated reconciliation. Schedule validity cannot demonstrate task execution. Browser viewport emulation does not establish hardware touch or assistive technology compatibility. Single-machine timings and individual model responses cannot establish accuracy or latency guarantees.

## Phase 03B.4C · Interface

The clean Chrome profile did not reproduce the original disappearing ink or white dark-theme tiles. Check the affected desktop again after refreshing the build. The [UI audit](UI_AUDIT.md) records measured colors and defensive changes. Linux snapshots can vary with browser or font updates. Automated scans and keyboard checks leave manual screen reader, physical projector and other browser testing open. Larger boards and detailed reports can still require vertical scrolling.

Runtime status reflects the most recent authorized check of approved models. A refresh cannot force eviction or predict when another model will unload. Client cancellation can leave the provider busy. The UI gates use synthetic runtime values and recorded replay. They do not measure live inference or GPU use.

## 03B.3A

[Camera preparation](CAMERA.md) has synthetic Chrome coverage only. No physical webcam acceptance, cross-browser guarantee, recognition, calibration or persistent visual memory. Device labels and permission reporting depend on browser support. Local scheduling affects measured rates and revocation latency.

## 03B.3B

Synthetic Chrome trials only. Printed identity can be copied, covered or misread. Anchor motion can invalidate assumptions even with four visible anchors. Lighting and blur caused measured failures. A four-point transform assumes a plane and cannot estimate metric depth. The local worker reserves a 128 MiB linear heap in this build. Titles and counts remain available outside compact overlays. No markerless recognition or planning. See [benchmark conditions](MARKER_BENCHMARK.md).

## 03B.3B.1 · Observation evidence

[Static synthetic tests](ROBUSTNESS_RESULTS.md) cannot establish webcam performance. Saturated paper resembles reflections. Sparse extrema can miss local blur. Hidden duplicates, drift, non-planarity and misplaced anchors can defeat otherwise stable geometry. Enhancement cannot restore clipped detail. The conservative workspace withheld 24 additional valid synthetic targets. No physical guidance, depth, persistent acceptance record or physical pass is implied.

## 03B.3C.1
The visual catalog is an offline research shortlist. Runtime fit, image support in the installed client/server pair, latency and accuracy remain unmeasured. [Diagram v1](VISION_EVALUATION.md) is a synthetic evaluator check. A typed name is an association that can become wrong if a marker changes hands. No model suggestion, physical acceptance, persistent registration, scene upload or language-driven recovery is enabled.

## Phase 03B.3C.2 · Synthetic visual inference

The [87 development requests](VLM.md) demonstrate limited diagram sensitivity and unreliable abstention. One GPU, one runtime and ordered trials with likely cache reuse. No separate encoder residency reading, CPU-only validation, camera inference, held-out score or recovery authority. The dedicated loopback service assumes a trusted local machine. Cancellation discards late responses and closes HTTP work but cannot guarantee immediate GPU preemption.

## Phase 03B.3C.2B · Comparative visual evaluation

[Matched results](VLM_MATCHED.md) are development evidence only. Synthetic objects occupy separated horizontal bands with a fixed palette. The pixel resolver cannot validate desk icons, partial or dim inputs. The extension includes repeated backgrounds and one duplicate question/image pair. Sampled counters include other processes. Live cancellation demonstrates discarded delivery, without proof of immediate GPU preemption. No CPU-only vision benchmark, reserved splits, private media, real-world recognition or physical action validation.

## Phase 03B.3C.3 · Human-confirmed names

[Object results](OBJECT_EVALUATION.md) describe 28 convenience photographs and two controls. The photos provide canonical regions alongside synthetic markers. Scene lighting, occlusion and pose affect tracking independently of those regions. The marker-pattern probe covers a single fixed corner. Unknown synonyms and instance changes within one category can evade warnings. False suggestions occur even on controls. No live scene recognition, persistence, physical transport or autonomous recovery. A stable marker is required to register. Service or resource refusal leaves manual naming available.
