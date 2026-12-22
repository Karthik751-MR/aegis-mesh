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
