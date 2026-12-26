# Verification strategy
Phase 0 checks contracts only. For each later change link requirements to fixture, expected evidence, command, platform and actual result. Keep failing seeds and add regression cases before fixing defects.

| Layer | Checks |
|---|---|
| Domain | Unit and property tests for transition invariants, nonnegative cost, dependency order, idempotent resume and unknown evidence. Compare small graphs to independent enumeration |
| Persistence and API | Real disposable PostgreSQL migrations, transaction failure, competing approvals, expired sessions, repeated requests and cross-owner reads |
| Privacy | Inject synthetic secret canaries into forbidden inputs and inspect exports, logs and events. Reject malformed, oversized, cyclic and unauthorized skills |
| Ghost | Browser tests with changed layout, alias collision, missing step, navigation and revoked consent. Assert actual resulting page state |
| Rewind | Seeded board frames plus separately labeled live sessions. Test blur, rotated anchors, missing markers, hands and occupied destinations |
| Echo | Temporary authorized tree and external sentinel. Inject crash before intent, after intent, after write and after verification. Compare full manifests and unique workbook keys after repeated resume. Test junctions on Windows |
| UI | Component and end-to-end checks for focus order, keyboard-only stop, contrast, accessible status announcements, reduced motion, empty and failed states |

Run fast tests, formatting, lint, type checks and build on each applicable change. Run integration and browser checks before phase sign-off. Keep physical and performance runs separate from CI. A skipped hardware test stays open. Use [evaluation protocol](RESEARCH_EVALUATION.md) for benchmark reporting.

## Phase 1 checks
Run make check on Fedora. Pytest uses the application lifespan and a synthetic exception route. Vitest uses mocked transport and dialog APIs. Playwright starts real loopback services, checks navigation, keyboard focus, console errors and overflow across four widths, substitutes one malformed response and terminates then restarts the API. The interruption intentionally produces connection refusals. Inspect both themes and offline screenshots under frontend/test-results after execution. Use the README for browser prerequisites.

## Hardware milestone
`make check` runs synthetic hardware tests in `tests/test_hardware.py`. Fixtures cover valid and malformed NVIDIA CSV, missing utilities and devices, denied access, unsupported counters and formats, command failures, timeouts, CPU-only operation, resolution deduplication, capture gating and incomplete frame counts. No physical devices are required.

For manual runs use the [Fedora commands](../README.md#optional-fedora-diagnostics). Compare sandbox and host evidence separately. Verify the reported free VRAM directly because driver reservations can affect totals. Record CUDA computation independently. Check that `make test-hardware` leaves streaming unverified. Only with fresh consent run `make test-camera` once. Require a successful exit, three V4L2 progress markers and the active width and height. Record errors or incomplete evidence without saving images or automatically retrying.

## Phase 2A database gate
Run make check and separately make test-db. The first covers settings, redaction, malformed imports, unconfigured and unavailable readiness, frontend database states and existing regressions. The second requires rootless Podman and actual PostgreSQL. Failure to start PostgreSQL fails the gate. No SQLite fallback or silent skips.

Each run uses randomly named aegis-test containers on dynamic loopback ports with fresh credentials and anonymous storage. Test code builds its own database configuration. Before migrations it checks the database name, port separation and empty schema. The downgrade case uses its own disposable instance. Cleanup checks the test prefix and ownership label and removes only that container and its anonymous volumes. If interrupted, inspect ownership and names before cleanup. Never prune shared storage.

Verify Alembic head, repeated upgrade retaining a synthetic identity, schema comparison, downgrade and re-upgrade, constraints, owner reads, immutable revisions, rollback, two concurrent writers, restricted grants and restart recovery through a live pool. Keep external service and backup rehearsals separate.

## Phase 2B authentication gate
Run make check, make test-db and make test-auth. The test-db gate includes db_tests/test_auth.py. Count those tests once. The separate test-auth command repeats them and provisions a new isolated database for frontend/auth-e2e. Never point browser enrollment at a user database. Verify server permissions and rollback with real PostgreSQL, including a 0001 legacy owner with two revisions migrated through 0002.

Playwright uses generated test credentials and two independent browser contexts. It covers mobile and desktop registration, login, safe redirect, reload, profile changes, sign-out and protected navigation. It verifies skill import and isolation, session revocation, password rotation, a real API interruption and a simulated 503 on the identity endpoint. PostgreSQL integration separately stops and restarts an isolated database. Screenshots in frontend/test-results/auth show empty entry forms and synthetic security pages. Keep test artifacts ignored. Run test-auth after the workspace browser suite to retain the screenshots.

## Phase 2C governance gate
Run make check for the policy matrix, client tests and public navigation. Run make test-db for all PostgreSQL migrations, outages, redaction, locks and workflow tests. Run make test-auth for isolated authenticated Playwright including Governance. The browser harness creates one synthetic administrator only after verifying the empty temporary database. Use make test-governance or make test-consent for focused reruns. Count each test once across overlapping commands.

The session-consent test double reads a fresh decision each tick and stops after revocation. The simulator tests compare table counts. Independent browser contexts check isolation and exercise an approval invalidated by a real synthetic revision. Test keyboard activation, dialog dismissal, dark and light layout and overflow at 360, 768 and 1440 pixels. Screenshots described in earlier phases are now opt-in only with explicit authorization. No test needs camera or screen access.

## Phase 03A gates
Run make check, make test-db, make test-auth, make test-governance and make test-ai sequentially. Tests use HTTPX mock transports, counted providers, disposable PostgreSQL and React fixtures. Verify unavailable hardware, malformed data, redirects, concurrency, cancellation, output limits, audit failure and cross-role denial. The routine authenticated browser run disables real provider calls and intercepts model data. Chrome checks authorized display, overflow, synthetic inference, rejection, permissions, interrupted status and reconnection. Browser test Vite uses a dedicated cache to coexist with the development process.

For a separately authorized host run use make test-ai-live, make ai-smoke and make ai-benchmark. The live browser variant contacts the real provider for inventory and generation and intercepts one offline response. Verify real service interruption separately via make ai-stop, make ai-status and make ai-start when the project runtime is idle. No GPU, model, camera or external network is required by ordinary inference tests. See [measurements](AI_BENCHMARKS.md).

## Phase 03B.1 gates
Run make benchmark-validate for integrity checks and make test-benchmark for deterministic grades, synthetic provider failures, real database authorization and React interactions. The routine suites only inspect public fixtures. The explicit validator checks the private split if present, without inference. Run the [development protocol](AEGIS_BENCHMARK.md) separately for actual performance evidence. No comparison or test run may implicitly advance to the final split.

## Phase 03B.4B gates

Use make check, make test-db, make test-auth, make test-governance, make test-ai, make test-benchmark, make test-recovery and make test-playground sequentially. The recovery gate includes test-verification. The playground gate combines parser, independent selection, disposable policy tests and Vitest delayed-response and editor checks. Focused reruns overlap the main totals.

Run make test-playground-e2e on free ports 18001 and 5174 with rootless Podman and Chrome. The isolated suite covers board edits, playback, cancellation, stale transitions, search limits, historical rejection, simulated inference responses, offline recovery, schedules, batches, keyboard, reduced motion, viewport sizes and restricted access. For separately authorized capture set AEGIS_TEST_SCREENSHOTS=1 on that command. Review frontend/test-results/playground before sharing. A later browser gate may clear test-results.

Use make test-playground-live separately with explicit authorization and the managed pinned model available. The live test checks that the actual answer reaches the UI and that valid actions receive independent evaluation. No particular model outcome is required. The existing make recovery-demo is the console example and make dev serves the graphical workspace.

## Browser quality since Phase 03B.4C

Run [the visual and accessibility gates](VISUAL_TESTING.md) on each frontend milestone. Use disposable accounts, inspect screenshots before and after and review contrast, focus, zoom and overflow on changed surfaces. Run `make test-accessibility` and `make test-visual` sequentially. They share ports with other Chrome tests. The visual test contains 16 comparisons and the accessibility suite contains repeated scans. Count each Playwright test once. The captured [audit](UI_AUDIT.md) documents coverage and limits.

## 03B.3A

Run make test-camera-unit for mocked sessions and math. Run make test-vision for those tests, PostgreSQL preview checks and make test-camera-e2e. Run make benchmark-vision-synthetic separately. No physical input. Count the overlapping suites once. Rewind adds three visual comparisons to the preceding 16. See [fixtures and manual acceptance](CAMERA.md).

## 03B.3B

Run make test-rewind for vision unit, printed asset, database and browser checks. make test-marker, make test-tracking and make test-spatial share tests. Run make test-vision separately for acquisition regressions. Use the [independent synthetic benchmark](MARKER_BENCHMARK.md) commands in sequence. Benchmarks use 5195 and the browser gates share 5174. No physical capture.
