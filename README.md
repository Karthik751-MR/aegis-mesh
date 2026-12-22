# Aegis Mesh
**Understand. Detect. Recover. Verify.**

Aegis-Mesh: An AI Control Plane for Secure Enterprise AI Governance and Multi-Model Orchestration

Phase 1 provides a runnable local shell and a read-only API. The research question is whether one recovery engine can preserve completed work across browser guidance, board restoration and interrupted file processing. These capabilities are previews.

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

Browser checks default to installed Chrome. Alternatively install the Playwright Chromium browser with `cd frontend && pnpm exec playwright install chromium` and run `PLAYWRIGHT_CHANNEL=chromium make check` from the root. Keep test ports free. Screenshots go to frontend/test-results. Expected proxy failures during deliberate interruption are followed by a verified reconnect. Production hosting is outside Phase 1.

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
