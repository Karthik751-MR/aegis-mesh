# Technology stack
Fedora Linux 45 is primary. Use [Python 3.12](https://devguide.python.org/versions/) via pyenv local 3.12.14, an isolated root .venv, [Node 24 LTS](https://nodejs.org/en/about/previous-releases) and pnpm 12.3.4. The installed Node version meets [Vite requirements](https://vite.dev/guide/). Never use global Python package installs.

## Verified direct dependencies
The root pyproject.toml describes Python groups. Install requirements.lock, the complete Fedora pip freeze snapshot for runtime and development. Refresh it only from a reviewed clean project environment. In frontend, use pnpm install --frozen-lockfile against pnpm-lock.yaml. Commit manifest and lock changes together. Metadata review covers direct packages. Recheck transitive notices before redistribution.

- [FastAPI](https://pypi.org/project/fastapi/) 0.168.4, [Pydantic](https://pypi.org/project/pydantic/) 2.14.4, pydantic-settings 2.16.4, pytest 9.2.0, Ruff 0.17.8 and mypy 2.5.0 are MIT. [Uvicorn](https://pypi.org/project/uvicorn/) 0.58.0 and HTTPX 0.29.0 are BSD-3-Clause.
- [React](https://github.com/facebook/react/blob/main/LICENSE) and React DOM 19.3.1, [Vite](https://github.com/vitejs/vite/blob/main/LICENSE) 8.4.4, React plugin 6.3.1, Tailwind 4.3.5, React Router DOM 7.18.8, TanStack Query 5.108.9 and Zod 4.6.7 are MIT. [TypeScript](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) 6.0.3 is Apache-2.0.
- [shadcn/ui](https://ui.shadcn.com/docs/installation/manual) is vendored as an adapted MIT button with its notice in frontend/SHADCN-LICENSE.txt. Lucide React 1.94.0 declares ISC. Inter 5.3.2 uses OFL-1.1 and loads locally. Button utilities include clsx 2.1.1 and tailwind-merge 3.7.3 (MIT), class-variance-authority 0.7.1 (Apache-2.0).
- Vitest 5.1.2, Testing Library React 16.3.3, ESLint 10.17.0, typescript-eslint 8.76.0 and Prettier 3.10.3 use MIT. Playwright Test 1.66.1 uses Apache-2.0. The installed Chrome browser is external to the project. Chromium is an alternative. Hypothesis remains deferred for runtime and algorithm work.

## Phase 2A persistence
Rootless Podman runs the official [PostgreSQL](https://www.postgresql.org/about/licence/) 17 image, tested with 17.12. Track [supported patch releases](https://www.postgresql.org/support/versioning/). [SQLAlchemy](https://pypi.org/project/SQLAlchemy/) 2.1.10, [Alembic](https://pypi.org/project/alembic/) 1.20.1 and [jsonschema](https://pypi.org/project/jsonschema/) 4.26.0 are MIT. [Psycopg](https://pypi.org/project/psycopg/) and psycopg-binary 3.3.10 are LGPL-3.0-only. Review bundled library licenses before redistribution. Binary wheels avoid a system libpq installation. Development uses types-jsonschema (Apache-2.0). See the lockfile for complete pins.

## Later additions
- Use Python heapq, collections and graphlib first. Avoid NetworkX unless analysis needs justify it. For Rewind test one [OpenCV](https://opencv.org/license/) build with ArUco and check bundled codec notices. OpenCV 4.5+ uses Apache-2.0. Verify the actual wheel API before pinning.
- For Echo use pathlib plus OS-specific containment primitives, [openpyxl](https://pypi.org/project/openpyxl/) (MIT) and [pypdf](https://pypi.org/project/pypdf/) (BSD-3-Clause) for text PDFs. Avoid [PyMuPDF](https://pypi.org/project/PyMuPDF/) by default due to AGPL/commercial licensing. Defer OCR for scanned pages and Pandas for larger tables.
- Evaluate local Ollama or another local runtime only after memory and latency probes. Review runtime, weights, datasets and each voice license separately. Defer Whisper, Piper, MediaPipe and detector weights. Avoid speech services that transmit data externally.

No paid service or mandatory GPU. Use the existing webcam with consent and reuse paper markers. Record direct and transitive notices before distribution. No project distribution license has been chosen.

## Fedora diagnostic tooling
`scripts/hardware.py` uses only the root Python 3.12.14 standard library, Linux procfs, filesystem statistics and optional system commands. NVIDIA's `nvidia-smi` supplies CSV driver and memory counters. Fedora's v4l-utils provides `v4l2-ctl` for enumeration, format queries and consented buffer discard. Fixed argument lists, C locale and timeouts keep probes bounded. The script is development tooling outside Core, Ghost, Rewind and Echo. No API, dependency lock, CUDA toolkit, PyTorch or model changes.

## Phase 2B
[Argon2-cffi](https://argon2-cffi.readthedocs.io/en/stable/api.html) 25.1.0 (MIT) and [email-validator](https://pypi.org/project/email-validator/) 2.4.0 (Unlicense) are pinned with their transitive dependencies. SQLAlchemy 2.1 supplies the PostgreSQL distinct_on expression. No token broker, external identity service or mail provider.

## Phase 03A
HTTPX 0.29.0 moves from test-only to runtime dependencies using the existing lock. The optional [Ollama release](https://github.com/ollama/ollama/releases/tag/v0.40.25) is installed outside tracked files. Its [source licence](https://github.com/ollama/ollama/blob/main/LICENSE) and bundled library notices apply separately from the Apache 2.0 Qwen model. No weights or binaries are redistributed. The Fedora lifecycle uses transient systemd user services. Hardware sampling uses Linux procfs and optional NVIDIA utilities. See [verified configuration](AI_RUNTIME.md).
