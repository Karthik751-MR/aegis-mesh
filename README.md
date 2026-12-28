# Aegis Mesh
**Understand. Detect. Recover. Verify.**

Aegis-Mesh: An AI Control Plane for Secure Enterprise AI Governance and Multi-Model Orchestration

Phase 03B.3C.3 adds [human-confirmed object registration](docs/SEMANTIC_REGISTRATION.md) in Rewind. Choose **Object tracking → Start object demo** with an authorized administrator account. Try a manual name or request a local suggestion for a [licensed photo](docs/OBJECT_SOURCES.md). Read [recognition results and errors](docs/OBJECT_EVALUATION.md). This workspace never accepts personal images or camera frames.

Phase 03B.3C.2B compares [two pinned vision models and independent pixel verification](docs/VLM_COMPARISON.md). Read the [matched results](docs/VLM_MATCHED.md) with coverage. In Model Management → Vision readiness, select Diagram 1 to replay a measured example without loading a model. Run `make test-vision-decisions audit-vlm-comparison` offline. Genuine runs require separate authorization and the project service.

Phase 03B.3C.2 enables [local Qwen3-VL evaluation](docs/VLM.md) for administrators on server-generated diagrams only. [Measured development results](docs/VLM_RESULTS.md) include incorrect and withheld answers. Run `make test-vision-inference` with disposable PostgreSQL for offline tests. On an authorized, provisioned host use `make ai-start`, then Model Management → Vision readiness → Development example → Evaluate diagram. Camera pixels stay in Rewind.

Phase 03B.3C.1 adds [session object names and visual readiness](docs/VISUAL_INTELLIGENCE.md), [candidate screening](docs/VISION_MODELS.md) and [Diagram v1](docs/VISION_EVALUATION.md). Try Rewind → Object tracking → Start demo → Object names → Use demo names. Model Management → Vision readiness shows research candidates and an administrator-only synthetic exercise.

Phase 03B.3B.1 adds [observation checks and manual acceptance](docs/OBSERVATION_QUALITY.md). With a configured account and database, run `make db-up`, `make db-check`, then `make dev`. Open [Rewind](http://127.0.0.1:5173/rewind) → Object tracking → **Start reliability demo & remember**. This uses synthetic pixels only. [Frozen results and reproduction](docs/ROBUSTNESS_RESULTS.md).

Phase 03B.3B adds [local ArUco tracking and session references](docs/MARKER_VISION.md). Open Rewind → Object tracking → Start demo. [Printable A4 set](frontend/public/markers/rewind.pdf) · [Synthetic benchmark](docs/MARKER_BENCHMARK.md). Physical acceptance remains unverified.

Phase 03B.3A adds [Rewind camera preparation](docs/CAMERA.md). Sign in at [Rewind](http://127.0.0.1:5173/rewind) and choose Start demo for generated shapes. Live local preview requires a permitted role, fresh consent and Start Camera. Preparation alone does not run identification or recording.

Phase 03B.4C improves [interface accessibility and readability](docs/UI_AUDIT.md). See the [design system](docs/DESIGN_SYSTEM.md) and run `make test-accessibility` and `make test-visual` separately using the [visual testing guide](docs/VISUAL_TESTING.md).

Aegis Core provides optional [local inference](docs/AI_RUNTIME.md), authenticated skill storage and [governance](docs/GOVERNANCE.md) in Aegis Core. The research question is whether one recovery engine can preserve completed work across browser guidance, board restoration and interrupted file processing. These capabilities are previews.

## Reading guide
- Start with [vision and MVP](docs/PROJECT_VISION.md), [progress](docs/PROGRESS.md), [roadmap](docs/DEVELOPMENT_ROADMAP.md) and [limitations](docs/KNOWN_LIMITATIONS.md).
- Review [architecture and layout](docs/ARCHITECTURE.md), [four modules](docs/MODULES.md), [stack](docs/TECH_STACK.md) and [decisions](docs/DECISIONS.md).
- Follow the [recovery model](docs/RECOVERY_ENGINE.md), [skill contract](docs/SKILL_FORMAT.md), [API](docs/API_CONTRACTS.md), [database](docs/DATABASE_DESIGN.md) and [security boundaries](docs/SECURITY.md).
- Check [test strategy](docs/TESTING_STRATEGY.md) and [evaluation protocol](docs/RESEARCH_EVALUATION.md) before making performance claims. Contributors should read [AGENTS.md](AGENTS.md).

For a paper walkthrough, open the [synthetic skill](docs/examples/board.aegis), assume the block is already in its slot but turned sideways, and trace which observation would permit verification.

## Start on Fedora Linux
Fedora is the primary development platform. Install GNU Make, pyenv with shell integration, Node 24 and pnpm 12.3.4. From a fresh checkout at the repository root run

```sh
pyenv install -s 3.12.14
pyenv local 3.12.14
make setup
make dev
```

Visit [Aegis Mesh](http://127.0.0.1:5173) and check [health](http://127.0.0.1:8000/api/v1/health) or [OpenAPI](http://127.0.0.1:8000/api/openapi.json). Stop both processes with Ctrl+C. Use separate terminals for make backend and make frontend when testing reconnection. No database, container, model or GPU required.

Setup creates the root .venv if missing, verifies isolation and patch version, upgrades its pip, installs requirements.lock and runs pnpm install --frozen-lockfile. For interactive Python use `source .venv/bin/activate`. Otherwise use .venv/bin/python. VS Code settings select that environment. Never install into Fedora Python. Keep local overrides in an ignored root .env using .env.example as a guide. Vite uses /api through its loopback proxy. An optional frontend/.env.local can set VITE_API_BASE to http://127.0.0.1:8000/api/v1 with a matching AEGIS_UI_ORIGIN. Restart after changes. Never place secrets in VITE variables.

## Verification
| Command | Scope |
|---|---|
| make test | Pytest and Vitest |
| make lint | Ruff, ESLint and formatting checks |
| make typecheck | Strict mypy and TypeScript |
| make build | TypeScript and production assets in frontend/dist |
| make e2e | Playwright with a separate API on 18001 and UI on 5174 |
| make check | All checks above plus pip check |

Browser checks default to installed Chrome. Alternatively install the Playwright Chromium browser with `cd frontend && pnpm exec playwright install chromium` and run `PLAYWRIGHT_CHANNEL=chromium make check` from the root. Keep test ports free. Optional screenshots go to frontend/test-results. Expected proxy failures during deliberate interruption are followed by a verified reconnect. Production hosting is outside Phase 1.

## Optional Fedora diagnostics
Run from the repository root with the existing Python 3.12.14 environment. Hardware probes are separate from `make check` and the application.

| Command | Evidence |
|---|---|
| `make doctor` | OS, CPU, RAM, workspace disk, interpreter, virtual environment, tools, GPU query and camera metadata. Informational even on CPU-only systems |
| `make test-gpu` | NVIDIA driver communication and reported total, used and free VRAM. CUDA computation remains unverified |
| `make test-hardware` | GPU query plus video enumeration and discrete resolutions for /dev/video0. Never starts a stream |
| `make test-camera` | **Activates /dev/video0** after metadata checks. Run only with explicit consent for this invocation. Discards three frames immediately and reports the active resolution |

The three test targets exit nonzero when their requested checks cannot be confirmed. Each external command has an eight-second timeout. No frames are saved, displayed or transmitted. Free memory varies. Missing tools and isolated devices are separate outcomes.

If Codex cannot see device nodes, request approval per command as described in [AGENTS.md](AGENTS.md). As a fallback run these read-only checks individually in a normal Fedora terminal and share only relevant readings. The first command may list processes.

```sh
nvidia-smi
nvidia-smi --query-gpu=name,driver_version,memory.total,memory.used,memory.free --format=csv
ls -l /dev/nvidia*
ls -l /dev/video*
v4l2-ctl --list-devices
v4l2-ctl -d /dev/video0 --list-formats-ext
```

These commands do not request frames. Use the separate camera target only when ready for live capture.

## Phase 2A · PostgreSQL on Fedora
The read-only shell still starts without PostgreSQL. For persistence run from the project root after setup with rootless Podman available. Check `podman info` and ensure loopback port 55432 is free. Use the official PostgreSQL 17 image. The first pull needs network access.

```sh
podman pull docker.io/library/postgres:17
make db-up
make db-migrate
make db-check
make dev
```

Start the API after the first database setup so it discovers the generated credentials. Open Settings to check the database or query [readiness](http://127.0.0.1:8000/api/v1/readiness). The existing health endpoint continues to report process liveness. A fresh cluster will report a schema mismatch until migrated.

| Command | Requirement and effect |
|---|---|
| `make db-up` | Rootless Podman. Creates or starts aegis-mesh-pg17 on 127.0.0.1:55432 and preserves its named volume |
| `make db-down` | Stops the managed container, retaining data and credentials |
| `make db-status` | Checks configured PostgreSQL connectivity and prints safe readiness fields |
| `make db-migrate` | Requires PostgreSQL and migration credentials. Applies pending Alembic revisions |
| `make db-current` | Reads the installed PostgreSQL revision |
| `make db-history` | Lists local migration history with no server |
| `make db-check` | Requires a reachable server, expected migration head and readable mapped columns |
| `make test-db` | Required separate integration suite using disposable PostgreSQL containers. No development server required |

Run both `make check` and `make test-db` for database changes. Normal automated checks require no database server. Keep the ignored .aegis directory private and retain it alongside the volume. See [database operations](docs/DATABASE_DESIGN.md) for external connections, roles, isolation, backup and recovery. The repository is [Karthik751-MR/aegis-mesh](https://github.com/Karthik751-MR/aegis-mesh).

## Phase 2B · Accounts
Use the existing repository-root Python 3.12.14 environment. After upgrading from Phase 2A, install the updated lock and migrate the local PostgreSQL database before signing in.

```sh
.venv/bin/python -m pip install -r requirements.lock
make db-up
make db-migrate
make db-check
make dev
```

Use [127.0.0.1](http://127.0.0.1:5173/register) consistently in the browser. The same-origin Vite proxy forwards /api. Use synthetic information during development. Registration creates a viewer. Sign in separately, then open Dashboard, Profile, Security or Skill Library. The public overview and diagnostics remain available without an account. Email addresses are unverified. There is no email delivery or recovery service.

| Command | Purpose |
|---|---|
| `make create-admin` | Create a new administrator interactively in the configured database. Requires a trusted terminal and migration credentials. No default password |
| `make sessions-cleanup` | Delete expired or revoked sessions and authentication events older than 90 days in the configured database |
| `make test-auth` | Run isolated authentication integration tests and a separate Playwright suite with disposable accounts |

Run make check, make test-db and make test-auth sequentially. Browser suites share test ports. See [account and security guide](docs/AUTHENTICATION.md) for the permission matrix and limitations.

## Phase 2C · Governance
After Phase 2B, use the same environment and lockfiles. Back up any valued data, run `make db-up`, `make db-migrate` and `make db-check` for Alembic 0003, then `make dev`. Sign in and open [Governance](http://127.0.0.1:5173/governance). Start with Simulator for synthetic decisions. My requests and Consents store real records. An independent operator or administrator is needed to review a draft receipt. Those governance examples do not activate adapters.

Read [governance](docs/GOVERNANCE.md) for examples, the policy matrix and integration requirements. Run `make test-policies` for pure decisions, `make test-governance` for decisions and disposable PostgreSQL workflows, or `make test-consent` for focused consent checks. The standard check includes policy and UI tests. Run the full database and account browser gates separately. Browser screenshot output is opt-in via AEGIS_TEST_SCREENSHOTS=1 for explicitly authorized synthetic runs.

## Phase 03A · Local inference
[Runtime setup](docs/AI_RUNTIME.md) covers the optional user-local Ollama installation and the two approved local models. [Benchmark results](docs/AI_BENCHMARKS.md) include GPU evidence, timings and incorrect answers. Existing features work with no inference service.

Use the existing .venv and locked dependencies. Upgrade the managed database with make db-migrate and check it with make db-check. Restart the development API after upgrading. For a configured workstation, run make ai-doctor, make ai-start, make ai-status and make dev. A fresh installation needs an explicit model pull as described in the guide. Open [Model Management](http://127.0.0.1:5173/models) after signing in. Viewer accounts can inspect approved information. Operators and administrators may test synthetic text. Hardware diagnostics and benchmark requests require administrator permissions.

Run make test-ai for isolated checks, make ai-smoke for a real request and make ai-benchmark for ten synthetic trials. The latter two require disposable rootless PostgreSQL and the local model. The optional make test-ai-live uses Chrome and real inference. Use make ai-stop to stop the project service only.

## Phase 03B.1 · AI intelligence evaluation

Open [Model Management](http://127.0.0.1:5173/models) as an administrator to run and compare synthetic development evaluations. Start with the [benchmark guide](docs/AEGIS_BENCHMARK.md), [scoring and splits](docs/BENCHMARK_METHODOLOGY.md) and [local Qwen baseline](docs/BENCHMARK_BASELINE.md). Run make benchmark-validate and make test-benchmark for verification. With the approved service running, make benchmark-smoke starts the development checkpoint, make benchmark-baseline continues it and make benchmark-report writes local JSON, CSV and Markdown. Only public data is available in a fresh clone. The database remains at 0004.

## Phase 03B.2A · Configuration experiments

Review the [paired results](docs/BENCHMARK_EXPERIMENTS.md), [failure audit](docs/BENCHMARK_FAILURE_ANALYSIS.md) and [reproduction procedure](docs/INFERENCE_OPTIMIZATION.md). Run make benchmark-audit offline. Real development runs are separate opt-in host commands. Model Management compares recorded configurations and exports paired results.

## Phase 03B.2B · Local language model comparison

Model Management supports the pinned 0.5B default and opt-in 7B candidate. See [installation and resource controls](docs/AI_RUNTIME.md), [E versus F](docs/MODEL_COMPARISON.md) and [suitability](docs/LANGUAGE_MODEL_EVALUATION.md). The dashboard shows local checkpoints. A fresh clone includes sanitized comparisons only. No startup download or background generation.

## Phase 03B.4A · Synthetic recovery

Run `make recovery-demo` for an offline board proposal, simulated failure and verified alternative. Run `make test-verification` for CPU checks including the independent permutation oracle. `make test-recovery` includes isolated PostgreSQL API tests. The [five authenticated endpoints](docs/API_CONTRACTS.md#synthetic-recovery) accept only synthetic states. They cannot execute a plan.

[State representation](docs/STATE_REPRESENTATION.md) · [Semantic checks](docs/SEMANTIC_VERIFICATION.md) · [Algorithms and limits](docs/RECOVERY_ALGORITHMS.md) · [Experiment G](docs/HYBRID_EVALUATION.md)

With the private F1 development checkpoint, `make benchmark-hybrid` replays existing outputs and `make benchmark-hybrid-report` prints the aggregate. Core verified or corrected 15/15 boards with 15/90 coverage. No new inference is needed.

## Phase 03B.4B · Recovery Playground

With a configured database and an operator or administrator account, run `make db-up`, `make db-check` and `make dev`. Open [Recovery Playground](http://127.0.0.1:5173/recovery) to edit a synthetic board, repair a schedule or reconcile a document batch. Try Experiment G replay without a model. For genuine local proposals, start the provisioned runtime separately and choose Ask local AI.

[Workspace and architecture](docs/RECOVERY_PLAYGROUND.md) · [One-minute and five-minute demos](docs/DEMONSTRATION_GUIDE.md) · [Verification](docs/TESTING_STRATEGY.md)
