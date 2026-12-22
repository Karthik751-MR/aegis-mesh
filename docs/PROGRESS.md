# Development status
## Phase 0 · 2026-12-22
Planning deliverables cover repository context, four contracts, state and recovery design, API, persistence, governance, skill format, research protocol and roadmap. Git initialized on main. At that checkpoint only documentation, schema and a synthetic example existed.

Passed on Fedora with Python 3.12.14 and temporary jsonschema 4.26.0 tooling. Checked 17 Markdown files, 23 local links, balanced fences, four module headings and ten phase gates. The Draft 2020-12 metaschema check and synthetic example passed. Eight mutations were rejected (version, action, extra command, permission, empty verification, malformed ID, traversal argument and revision). Backend dependency dry run resolved. Mermaid rendering, semantic import, Windows, hardware, runtime and performance tests remain unverified.

## Phase 1 · 2026-12-22 · Complete on Fedora
Local checkpoint c6b66be preserved Phase 0. The application now serves lifecycle readiness, build information, module capabilities and OpenAPI. The React shell includes nine destinations, Core detail, themes, typed polling, explicit unavailable states and reconnection. The three domain modules remain previews. No database, authentication, inference or automated operations.

Verified make setup and make check on Fedora, including a separate clean export of the staged implementation with fresh .venv and node_modules. Both runs passed 12 backend, 7 frontend and 6 Playwright tests. Ruff lint and format, mypy strict, ESLint, Prettier, tsc, Vite production build and pip check passed. Chrome 159 covered 1440, 1280, 768 and 360 px, malformed metadata, real backend interruption and automatic restart recovery. Normal navigation produced no console errors or horizontal overflow. Inspected desktop, tablet, mobile and offline renders. Verified make dev through the proxy and confirmed both ports released after termination. The HTTPX deprecation warning and hardware constraints are recorded in [limitations](KNOWN_LIMITATIONS.md).

## Pre-Phase 2 hardware verification · 2026-12-22

**Developer's independent Fedora host report.** RTX 4060 Laptop GPU, driver 620.85.02, CUDA driver support 13.5, 8188 MiB total and 7756 MiB free VRAM, about 15 GiB RAM. NVIDIA nodes nvidia0, nvidiactl, nvidia-modeset, nvidia-uvm and nvidia-uvm-tools plus video0, video1 and media0 under /dev. USB2.0 HD UVC WebCam, v4l-utils installed and systemd-detect-virt returned none.

**Codex sandbox.** Fedora 45, i7-12700H with 20 logical CPUs, 15.23 GiB RAM (5.21 GiB available), 191.96 GiB free workspace disk and isolated Python 3.12.14. systemd-detect-virt returned container-other. Driver and webcam metadata were readable through procfs and sysfs. Neither tool could enumerate usable devices. NVIDIA, video and media0 nodes were hidden.

**Codex approved host observations.** The six individual README probes confirmed all listed NVIDIA and video nodes, the media0 association and the reported GPU, driver and CUDA UMD versions. NVIDIA reported 8188 MiB total, 102 MiB used and 7756 MiB free. The USB2.0 HD UVC WebCam advertised MJPG and YUYV at 1280×720, 640×480, 352×288, 320×240, 176×144 and 160×120. At 720p it advertised 30 fps MJPG and 10 fps YUYV. The new make test-hardware target passed on the host without streaming.

**One-time authorized capture.** A separate bounded v4l2-ctl invocation on /dev/video0 reported three frames at 1280×720 MJPG and exited successfully without errors. Buffers were discarded immediately. No display, saving or transmission. The process exited and released the device. Consent is spent. The Python handler for make test-camera was exercised with synthetic responses only.

**Regression checks.** make check passed 36 Python tests (12 existing and 24 diagnostic), 7 frontend tests and 6 Playwright tests plus formatting, lint, strict types, production build and pip check. The existing Starlette HTTPX warning remains. No application module changes or CUDA compute test.

## GitHub integration · 2026-12-22
Verified the empty official remote, reviewed outgoing files and backed up unpublished history privately. Replaced personal commit email metadata with the repository-local GitHub noreply address. Trees, timestamps and messages matched. Published c6b66be, 0c8c1f8 and 601046e and verified the remote tip. Expanded ignore coverage and documented the permanent workflow.

## Phase 2A · 2026-12-22 · Complete on Fedora
Core now owns PostgreSQL identity stubs, seeded roles, memberships, owned skills and immutable revisions. Added bounded .aegis import validation, transaction handling, migration 0001, separate readiness and Settings status. No public mutations or authentication. Published and synchronized 4923daa after acceptance.

Rootless Podman worked with host approval. Verified PostgreSQL 17.12 on 127.0.0.1:55432, missing schema before migration, current head afterward and the same current schema after a managed stop/start. Verified the running shell, health, modules and readiness through the development proxy. Disposable databases confirmed repeated upgrade, schema comparison, separate downgrade and re-upgrade, concurrent revision conflict, rollback, runtime restrictions and a synthetic skill surviving restart with API reconnection.

Passed make check and make test-db. The 49 existing tests plus 27 new Python, 4 new frontend and 17 PostgreSQL tests total 97. Ruff, ESLint, Prettier, strict mypy, TypeScript, Vite build and pip check passed. Existing HTTPX warning remains. External deployment, production TLS and backup recovery rehearsal remain unverified.

## Phase 2B · 2026-12-22 · Fedora
Extended the existing user and role model with Alembic 0002, Argon2id credentials, database sessions, permission mappings, authentication events and owner-only skill endpoints. Added account entry, dashboard, profile, security, event review and library pages. Public overview and service checks remain available. See [account guide](AUTHENTICATION.md).

Verified fresh and legacy upgrades in disposable PostgreSQL, including a preserved owner and two revisions. The development database had zero users, skills and revisions before upgrade and passed db-check at 0002. No test identities or administrator were created there. Tested concurrent duplicate registration, permissions, independent browser sessions, revocation, isolation, rate limits and outage recovery. Generated synthetic screenshots for 1440 and 375 px.

Quality gates cover 71 Python unit/API tests, 14 Vitest tests, 40 PostgreSQL tests including 23 authentication tests, 6 workspace Playwright tests and 7 account Playwright tests. Count the 23 repeated by make test-auth only once. Ruff, ESLint, Prettier, strict mypy, TypeScript, production build and pip check passed. Existing Starlette HTTPX deprecation and environment warnings remain. Browser 503 handling uses an intercepted response alongside a separate real PostgreSQL interruption in integration tests.

## Next milestone
Phase 2C awaits explicit instruction. Advanced policy, consent and governance acceptance gates remain open.
