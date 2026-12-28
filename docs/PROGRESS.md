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

## Phase 2C · 2026-12-22
Core now owns 22 registered actions, a deterministic evaluator, versioned policy overrides, assigned approval, personal consent, event history and a read-only simulator. The four-module boundary is unchanged. See [governance](GOVERNANCE.md) for the acceptance walkthrough.

Verified fresh migrations, an active 0002 account session and two preserved legacy skill revisions through 0003, isolated downgrade and re-upgrade, and PostgreSQL outage recovery. The managed development database migrated from 0002 to 0003 with zero users, sessions, authentication events, skills or revisions before and after. Readiness passed. No fixture accounts were created in development.

Governance verification includes competing reviews and consumption, transaction rollback, expiration, material changes, scoped session checks, owner revocation stopping an observation double and synthetic canary exclusion. Browser screenshots were excluded. No inference, autonomous action, physical observation, file workflow or external provider was enabled.

All 199 unique tests passed with no skips. The 138 previous tests gained 26 Python policy cases, 3 Vitest cases, 26 PostgreSQL cases and 6 authenticated Playwright cases. Totals are 97 Python unit/API, 17 Vitest, 66 PostgreSQL, 6 workspace Playwright and 13 authenticated Playwright. Focused reruns overlap those totals. The browser suite verified the four decision outcomes, private access rejection, approval with audit, consent revocation, revision invalidation, administrator policy changes and keyboard interaction at 1440, 768 and 360 px. Ruff, formatting, ESLint, strict mypy, TypeScript, production build and pip check passed. The existing Starlette HTTPX warning remains.

## Phase 03A · 2026-12-22 · Complete
Core adds governed loopback inference with an asynchronous provider contract, a digest-pinned Ollama adapter, metadata-only governance events, four AI permissions and 26 total registered actions. Alembic 0004 adds seven role mappings only. The managed database passed db-check at 0004. The live development proxy returned ready and rejected unauthenticated AI access. No development accounts were added.

The user-local Ollama 0.40.25 archive and single qwen2.5:0.5b model were checksum verified. A first 45-second request timed out. After tuning the bounded deadline, a separate cold smoke returned Mars in 2.39 seconds. The [ten trials](AI_BENCHMARKS.md) completed with 100% GPU residency reported, peak 650 MiB VRAM used system-wide, 90% peak GPU utilization, 93.48 ms median warm API latency and 3/10 task checks passing. This is infrastructure evidence only. See [runtime setup](AI_RUNTIME.md).

All 267 routine tests passed without skips. The previous 199 gained 47 provider and resource cases, 11 PostgreSQL integration cases, 8 UI tests and 2 Playwright tests. Totals are 144 Python unit/API, 25 Vitest, 77 PostgreSQL, 6 workspace Playwright and 15 authenticated Playwright. Focused reruns overlap. Two additional live browser executions verified the actual model interface and denial paths, with a simulated outage response. A separate real stop, offline check and restart passed. No webcam or screen capture. Ruff, formatting, ESLint, strict Python and TypeScript checks, production build, pip check and all requested make gates passed. Existing Starlette HTTPX and environment warnings remain.

## Phase 03B.1 · 2026-12-22 · Complete
Core adds [Aegis Benchmark v1](AEGIS_BENCHMARK.md) inside Model Management. Validated 150 synthetic cases across eight categories, split 90/30/30 by family. Private final materials remain outside Git. Preserved four modules, 26 actions, migration 0004 and locked dependencies. No model acquisition, device capture, routing, memory or production recovery work.

The live [Qwen development baseline](BENCHMARK_BASELINE.md) used three smoke cases and resumed for 87 more. All 90 returned answers, 69 stopped normally, 14 passed structure and 3 earned credit. Warm median 74.41 ms and p95 279.01 ms. Sampled peak 652 MiB VRAM and 7529 MiB RAM system-wide. Verified JSON, CSV and Markdown exports, rechecked every grade and independently recomputed counts and latency. No validation or held-out inference.

Passed make check, test-db, test-auth, test-governance, test-ai and test-benchmark sequentially with no skips. 299 unique tests comprise 170 Python, 29 Vitest, 79 disposable PostgreSQL, 6 workspace and 15 authenticated Playwright. Focused gates overlap. Authenticated browsers used intercepted provider data and included the benchmark controls at 1440, 768 and 360 px. Lint, strict types, formatting, production build and dependency checks passed. The existing Starlette HTTPX warning remains.

## Phase 03B.2A · 2026-12-22 · Complete

[Controlled experiments](BENCHMARK_EXPERIMENTS.md) reused all 90 original A responses and added 360 real local development generations, including 12 smoke slots. Accuracy was 3, 3, 3, 6 and 13 out of 90 for A through E. The [failure analysis](BENCHMARK_FAILURE_ANALYSIS.md) separates length stops, structural errors and semantic failures. Evaluator 1.1 corrected procedure syntax with no change to A counts. All 89 objective references and negative probes passed. Frozen fixtures and historical measurements remain intact. No inference on either reserved split.

Added [versioned profiles](INFERENCE_OPTIMIZATION.md), internal schema forwarding, resumable isolated runs, dashboard outcome filters and paired exports. Verified all 21 comparison files locally. No new dependencies, model downloads, device capture, migrations, actions or production execution.

Passed make check, test-db, test-auth, test-governance, test-ai, test-benchmark, benchmark-validate and benchmark-audit. 323 unique tests passed with no skips (193 Python, 30 Vitest, 79 disposable PostgreSQL, 6 workspace and 15 authenticated browser). Focused suites overlap. A direct pytest invocation lacked the project import path. The repository module invocation passed. An initially ambiguous browser throughput locator was scoped to the inference result and the full authenticated suite passed on rerun. The existing Starlette HTTPX deprecation warning remains.

## Phase 03B.2B · 2026-12-22 · Complete

Integrated the pinned Apache 2.0 Qwen 2.5 7B Q4_K_M candidate through the existing Ollama adapter. Added explicit approved selection, residency checks, idle switching, startup recovery, guarded F1 checkpoints, paired model inspection and sanitized exports. Preserved the 0.5B default, four modules, 26 actions, migration 0004 and locked dependencies.

[Experiment F](MODEL_COMPARISON.md) used 23 smoke slots and 67 continuation slots with identical prompts, output limits and evaluator to E. Two separate synthetic probes bring new real requests to 92. F earned 29/90 against E's 13/90, with 24 gains and eight regressions. F had 90 valid structures, 60 semantic failures, one human review, zero length stops, 160.19 ms warm median and 4639 MiB sampled peak host VRAM. No reserved inference. Cross-checked 180 distinct E and F requests and all three sanitized exports. Reinvoking the completed benchmark offline left both checkpoints unchanged.

The [suitability assessment](LANGUAGE_MODEL_EVALUATION.md) records every failed target and limitations. No permission task passed. Neither model can confer any authority. The managed service unloaded normally and recovered from a restart after fixing the Linux TIME_WAIT preflight. No unrelated service changes. The project unit is offline again.

All 339 unique tests passed with no skips (207 Python, 32 Vitest, 79 disposable PostgreSQL, 6 workspace and 15 authenticated browser). Passed make check, test-db, test-auth, test-governance, test-ai, test-benchmark, benchmark-validate, benchmark-audit and benchmark-compare. Focused suites overlap. An initial authenticated UI test failed to locate the wrapped select by label. The exact combobox role and accessible name worked on rerun with both model values checked. Routine provider tests were simulated. The existing Starlette HTTPX deprecation warning remains.

## Phase 03B.4A · Deterministic semantic verification

Implemented immutable Core state projections, discrepancy evidence, restricted simulation, independent replay and bounded planning for boards, future schedules and interrupted synthetic operations. Added five authenticated POST previews and core.recovery with the existing session, role, policy and audit infrastructure. No migration, dependency, model or functional module changes.

[Experiment G](HYBRID_EVALUATION.md) reused 15 preserved development outputs from the 7B F1 checkpoint. Six correct raw proposals were retained and nine incorrect proposals replaced. Both deterministic and hybrid achieved 15/15 supported and 15/90 with abstention elsewhere. The other 75 include one human review. No reserved inference and zero new model requests. F stays 29/90. Median Core assessment was 159.483 microseconds. No physical or external action was attempted.

[Independent BFS](RECOVERY_ALGORITHMS.md) passed 46,080 arrangements across six to eight components plus 600 randomized larger pairs. Initial focused checks caught a mistaken alternative-swap fixture and unnecessary movement of an unrelated ready step. Corrected the test sequence and prioritized the blocked step's prerequisites. All 404 unique automated tests passed with no skips (269 Python, 32 Vitest, 82 disposable PostgreSQL, 6 workspace and 15 authenticated browser). Exhaustive states are not additional test counts. Passed make check, test-db, test-auth, test-governance, test-ai, test-benchmark, test-recovery, benchmark-validate, benchmark-audit, recovery-demo, benchmark-hybrid and benchmark-hybrid-report. Focused suites overlap. The existing Starlette HTTPX deprecation warning remains.

## Phase 03B.4B · Interactive Recovery Intelligence Playground · 2026-12-22

Completed the [Recovery Playground](RECOVERY_PLAYGROUND.md) within Core. Three synthetic editors share versioned planning, policy checks, isolated previews, playback, interruption, timeline and presentation controls. The board adds explicit local inference and a labeled Experiment G replay. No new models, dependencies, migrations, credentials or hardware capture. See the [demonstration scripts](DEMONSTRATION_GUIDE.md).

All 444 unique routine checks passed without skips. The prior 404 gained 15 Python, 13 frontend, three PostgreSQL and nine playground browser tests. Totals are 284 Python, 45 Vitest, 85 disposable PostgreSQL, six workspace, 15 account and nine playground Playwright. The separate live browser test passed twice with actual 7B generation. Both empty proposals failed the goal. Core selected one verified exchange. [Timing and scope](RESEARCH_EVALUATION.md) distinguish these observations from Experiment G.

Passed make check, test-db, test-auth, test-governance, test-ai, test-benchmark, test-recovery including test-verification, test-playground, test-playground-e2e, test-playground-live, benchmark-validate, benchmark-audit and recovery-demo. Focused reruns overlap. The permutation oracle and 600 randomized arrangements passed. Chrome checked 360–1440 px, keyboard controls, reduced motion, both themes, stale responses, restricted access and offline inference fallback. Reviewed synthetic screenshots. Corrected a test selector that counted unrelated shell controls, a strict test annotation, procedure reference ordering and vacancy counts. The existing Starlette HTTPX warning remains.

## Phase 03B.4C · UI stabilization

Reviewed the running Chrome UI before and after changes. The [audit](UI_AUDIT.md) tracks 12 confirmed findings and four reported rendering risks. Updated semantic themes, navigation, overview, account dashboard, model conflict feedback and recovery presentation. The release remains 0.1.0. Added [design guidance](DESIGN_SYSTEM.md) and [browser quality gates](VISUAL_TESTING.md).

452 distinct tests passed. The 284 Python, 46 Vitest, 85 PostgreSQL, six workspace, 15 authenticated and nine playground tests are joined by six accessibility tests and one visual test. The latter gates include 78 axe scans and 16 reviewed image comparisons. Clean Chrome did not reproduce all desktop symptoms. See the audit for the remaining manual checks.

Passed make check including the production build, test-db, test-auth, test-governance, test-ai, test-benchmark, test-recovery including test-verification, test-playground, test-playground-e2e, test-accessibility and test-visual. An interrupted test-auth invocation was rerun successfully. Focused checks overlap the totals. The existing Starlette warning remains. No live inference, camera, hardware changes or migrations.

## Phase 03B.3A · Rewind camera preparation

The verified base was 91009e9. Its 452-test count is historical. Rewind now offers generated patterns and a separately authorized local video session with bounded scene analysis. Core enforces the new preview rule and existing camera gate. No model, package, schema, driver or permission change. See [design, measurements and manual acceptance](CAMERA.md).

The workflow queue now pages five rows at a time and explains overlapping review flags. Predictions are marked before application. Runtime status polls every ten seconds when loaded and thirty when idle, pausing in the background or after errors. Known synthetic runtime and benchmark fixtures are labelled. Existing model selection and manual retry remain explicit.

494 distinct automated cases including one synthetic benchmark. The breakdown is 284 Python, 75 Vitest, 91 PostgreSQL, six workspace, 15 authentication, nine playground, six accessibility, one visual, six camera browser and one synthetic benchmark. Focused targets overlap these counts. Coverage includes 84 axe scans and 19 image comparisons. The camera suite uses separate disposable accounts after repeated sign-ins and preview starts reached the per-account throttle. Production limits are unchanged.

Physical acceptance remains unverified. No live AI, private evaluation, camera or microphone was used. The existing Starlette test client deprecation and Vite chunk warnings remain. Phase 03B.3B is pending separate authorization.

## Phase 03B.3B · ArUco identification and spatial state

Started from clean main at 002e4e5. The historical 494 included one synthetic benchmark. The comparable automated test base is 493. Rewind now decodes DICT_4X4_50 from local pixels, tracks marker identities, estimates normalized planar poses and compares temporary structured references. Core revalidates distinct marker consent and parent gates. No image endpoint, permanent observation store, schema change, language model or physical planner. See [printing, demonstration and acceptance](MARKER_VISION.md).

[Vision benchmark v1](MARKER_BENCHMARK.md) covers 42 generated conditions with 252/262 correct sightings and zero false positives. Two concurrent five-minute streams delivered 9.92 FPS per resolution at a paced 10 Hz. The instrumented run retained no tested session or media element after disposal. The clean six, twelve and sixteen cases passed. Occlusion, blur, noise and glare caused missed detections. Physical hardware performance and printed-marker acceptance remain unverified.

The separate regression inventory is 512 unique test cases including 284 Python, 86 Vitest, 96 PostgreSQL, six workspace, 15 authenticated, nine playground, six accessibility, one visual, six camera and three marker browser tests. The 21 image comparisons, 88 axe scans, standalone print check, synthetic benchmarks and reruns are not added again. The playground keyboard test initially saw an old state while frontend edits were in progress. A separate clean run passed all nine journeys. The production asset smoke check decoded marker 17 and found no OpenCV resource on the overview. The existing Starlette deprecation and Vite chunk warnings remain.

Phase 03B.3C has not started.

## Phase 03B.3B.1 · Observation reliability

Continued the in-progress milestone on 58b6c68. Added [evidence checks, tolerance bands and manual acceptance](OBSERVATION_QUALITY.md), a one-click synthetic walkthrough and combined disturbances in Rewind. Four modules remain. No new dependencies, spend, model download, camera session, AI call or private evaluation.

[Historical and frozen results](ROBUSTNESS_RESULTS.md) separate detection from workspace release. Historical recall rose from 252/262 to 258/262 under the contrast probe. Across 288 frozen scenes the workspace projection accepts 156 correct decisions, withholds 108 required and 24 usable cases and has zero false matches. Printed-marker acceptance remains unverified. Phase 03B.3C is outside this milestone.

535 distinct tests comprise 284 Python, 107 Vitest, 96 disposable PostgreSQL, six workspace, 15 authentication, nine playground, six accessibility, one visual, six camera, three marker and two reliability browser cases. Separate checks include 88 axe scans, 21 screenshot comparisons, 22 SVGs, three PDF pages, synthetic benchmarks and repeated measurements. Reviewed desktop, tablet, mobile and short presentation captures. Only the two marker pages and the overview milestone labels changed baselines. A hidden explanation initially collided with the browser displacement locator. Rewording the explanation kept the original assertion. Source reload interrupted a stress attempt and the shared port blocked a simultaneous print check. Disabled hot reload for stress and repeated checks separately. Starlette test client deprecation and main bundle size warnings remain.

## Phase 03B.3C.1 · Local visual intelligence readiness

Verified clean main at 381dd29 and the two existing text manifests. The managed Ollama service was offline. Added [visual contracts and manual registration](VISUAL_INTELLIGENCE.md), [model screening](VISION_MODELS.md) and the [versioned diagram evaluator](VISION_EVALUATION.md). Both API additions are guarded GET routes. The exact OpenAPI route inventory initially failed and now explicitly checks both read-only contracts. The four modules and original benchmarks remain intact.

605 distinct automated tests comprise 343 Python, 115 Vitest, 97 PostgreSQL and 50 browser cases (six workspace, 15 authenticated, nine playground, six accessibility, one visual, six camera, three marker, two observation and two registration/catalog). Separate evidence includes 90 axe scans, 21 visual comparisons, 22 SVGs and three PDF pages, 21 diagram tasks and 63 evaluator controls. A combined shell stopped after camera tests and the remaining gates were restarted separately. Reviewed both themes, narrow screens, tablet, desktop and short presentation captures. Only the milestone footer, registration and model catalog baselines changed. Production build passed with the existing main-chunk warning (504.80 kB). Starlette test-client deprecation remains.

No expenditure, new dependency, model download, live inference, webcam, microphone, private split evaluation or physical acceptance. The 2B instruction package is proposed for a future authorized trial. Phase 03B.3C.2 has not begun.

## Phase 03B.3C.2 · 2026-12-26
Started at 4376226 on main. Retained four modules. Installed only the [verified Qwen3-VL 2B Instruct artifact](VLM.md) in ignored project storage. Added Core generation for fixed synthetic IDs, live authorization and revalidation, status and exact PNG previews, administrator evaluation, offline exports and research-only deterministic checks. Raw trials and system samples stay ignored. No physical capture, private split, additional model, hardware setting changes or expenditure.

[Measured results](VLM_RESULTS.md) cover 87 genuine generations. Six smoke, twelve paired images, six image-free and 63 development requests across three variants. Schema constraints fixed malformed replies but eight of nineteen decisions were wrong in B. More explicit instructions in C withheld fifteen of seventeen answerable cases. Only one of six paired trials passed both sides. The four-module recovery system remains independent. The next decision is whether to authorize a separate 4B comparison. No subsequent phase started.

### Verification · 2026-12-28

Resumed the uncommitted milestone. Verified the existing official manifest and five content files, reproduced the original report from all 87 completed slots and added category breakdowns. No benchmark request was repeated. An independent authenticated live check on a new synthetic square returned valid JSON and an unnecessary hold in 3,513 ms. Verified full reported GPU residency, automatic unload and managed service shutdown. See [installation check](VLM.md#independent-installation-check--2026-12-28). Added configuration mismatch and correlation checks, an explicit browser simulation label and vision workspace zoom coverage.

Passed 641 distinct automated tests with no skips. Counts are 377 Python, 115 Vitest, 98 disposable PostgreSQL and 51 browser tests. Focused reruns overlap. Separate checks include 63 evaluator controls across 21 frozen diagrams, 90 axe scans, 21 visual comparisons, three printed pages and 22 SVGs. Model page contrast measurements were 7.58 and 6.76. Passed make check, strict types, formatting, lint, build, dependency check, database, identity, governance, AI, benchmark, recovery, playground, synthetic camera, Rewind, reliability, multimodal, registration, inference, accessibility and visual gates. An interrupted database run was cleaned up and repeated in full. Corrected an ambiguous browser assertion and added the repository root to pytest import paths for direct invocation. The existing Starlette test client deprecation remains. No separate text model trials, physical media, held-out evaluations or new marker performance runs.

## Phase 03B.3C.2B · 2026-12-28

Started at 949762d on clean main. Reproduced the historical 87 measured responses and kept the independent 88th live check separate. Verified both manifest pins and layers. Added only the authorized 4B model in ignored project storage and Pillow 13.0.0 in the local venv. Core owns typed perception, pixel checks and decisions. No new module, schema or authority. See [study](VLM_COMPARISON.md), [tables](VLM_MATCHED.md), [machine-readable summary](vlm-matched.json) and [browser evidence protocol](VISUAL_TESTING.md).

Completed 396 primary slots in four arms plus one post-generation technical failure. B/D scored 11/21 and 13/21, then 36/60 and 45/60. E/F correctly held on every required probe but lost many answerable cases. Pixel-only scored 17/21 and 56/60. The extension has 59 distinct stimuli. Preserved all 60 frozen slots and included a separate sensitivity analysis. No semantic retry. Genuine authenticated browser acceptance added two completed demonstrations and one cancelled request outside the research run. Verified conflict handling, natural unload, idle service shutdown and separate real outage fallback. Inspected ten genuine panel captures. No webcam, microphone, validation/final splits, other model pulls or expenditure.

658 distinct routine tests comprise 393 Python, 115 Vitest, 98 disposable PostgreSQL and 52 browser cases. Two additional separately invoked browser checks covered live inference and managed downtime. Count focused subsets only once. Additional evidence includes 63 original controls, 180 extension controls, 90 accessibility scans, 21 visual comparisons and decoding 22 SVGs plus three rasterized pages. Inspected four intentional baseline changes before the clean comparison. Authentication, governance, text AI, evaluation, recovery, playground, synthetic camera, Rewind, reliability, multimodal and registration regressions passed. Existing Starlette test-client deprecation remains. No new text model, long-running marker performance, CPU-only VLM or physical media trials. Phase 03B.3C.3 remains unstarted. Keep physical execution out of scope pending separate design and authorization.

Final make check passed, including Ruff, Prettier, ESLint, strict mypy (78 source files), TypeScript, production build, workspace browser tests and pip check. The offline replay verified all completed slots and reproduced both exports byte for byte.

## Phase 03B.3C.3 · 2026-12-28

Started on clean main at 403905d with four functional modules. Added the [object inspector and photo demo](SEMANTIC_REGISTRATION.md) to Rewind, a governed identification route in Core, 28 attributed public photos and two generated controls. OpenCV reads the composed markers. People retain control over session names. A disagreement pauses name-based guidance without altering the pose reference. No new models, physical input, cloud service or additional expenditure.

[Development evidence](OBJECT_EVALUATION.md) separates 36 preliminary 4B responses and a RAM refusal from 56 measured requests under the revised prompt. The 4B category matched 24/28 full photos. A ruled control produced a false notebook claim. Both models matched 5/6 shared categories. Historical diagram scores and private splits are unchanged.

Separately invoked authenticated browser checks covered live 4B identification, 2B contention, cancellation, selection changes, human correction, conflict resolution, manual fallback and a stopped runtime. An early browser assertion matched both current status and history. It now checks the current status directly. Reviewed 14 live inspector captures in two themes and the rendered marker scene. Corrected widescreen scaling, preserved explicit model selection across marker changes and verified the service was idle before shutdown. Captures and raw checkpoints remain local.

Final verification passed 696 distinct routine tests across 415 Python, 128 Vitest, 99 disposable PostgreSQL and 54 browser cases. The two separately invoked live and outage journeys are additional. Final make check passed including strict typing, formatting, lint, production build and pip check. The diagram audits passed 63 and 180 controls. All six accessibility tests and 21 visual baselines passed. A late mobile breakpoint notification could close keyboard navigation. Added a regression test and close only when returning to desktop. A separate navigation timeout did not recur on the full rerun. Only the two reviewed overview footer baselines changed. Phase 03B.3D remains unstarted.
