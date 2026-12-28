# Working agreement
Read README.md, docs/PROGRESS.md, docs/DECISIONS.md and the relevant contracts first. Inspect Git status and actual dependencies. Preserve existing work. Explain changes briefly and implement only the requested phase. Stop at its boundary.

Keep exactly Aegis Core, Ghost, Rewind and Echo in one modular monolith. Keep policy, planning and independent verification in Core. Support offline CPU operation on Fedora first. Check upstream licenses and compatible versions before adding packages. Avoid unrequested model downloads.

Treat observations, skills and inference as untrusted data. Require scoped consent, least privilege, explicit approval for consequential actions, safe cancellation and redacted logs. Never generate shell commands or capture private inputs. Use synthetic fixtures only.

Use typed public contracts, centralized configuration, structured errors and migrations. Test normal, invalid, denied, interrupted and recovery paths as applicable. Run relevant lint, type, build and interaction checks. Diagnose failures and verify roadmap gates. Update progress, decisions, limitations and affected contracts. Report measured results, skipped tests, blockers and next phase. Label simulations and proposals clearly.

## Permanent environment rules
Fedora Linux on the developer's laptop is primary. Keep Windows portability practical. Distinguish sandbox device visibility from host capability. Never change system Python, install globally, use sudo pip or use --break-system-packages.

Use pyenv local 3.12.14 and the committed .python-version. Inspect pyenv versions and the existing root .venv first. Preserve a valid environment. If absent use python -m venv .venv with the selected interpreter. Activate with source .venv/bin/activate and upgrade pip inside it. Verify python --version, which python, python -m pip --version, sys.prefix != sys.base_prefix and python -m pip check. Use .venv/bin/python explicitly across shells. Install only into this environment. Keep requirements.lock resolved and .venv ignored.

Use pnpm exclusively under frontend and retain pnpm-lock.yaml. Run make check before sign-off.

## Hardware diagnostics
Start with `make doctor` in the normal sandbox. Distinguish developer reports, sandbox readings, approved host readings and synthetic tests. Hidden nodes cannot establish hardware absence. When isolated, use Codex shell approval (`sandbox_permissions=require_escalated`) separately for each necessary read-only command listed in the README. Explain the device and purpose in the justification. Respect refusals and use the manual Fedora fallback. Never bypass isolation or change permissions, ownership, drivers or SELinux.

Keep hardware probes out of automatic checks and app startup. Camera metadata queries do not grant capture consent. Only run `make test-camera` with explicit authorization for that invocation and device, plus host approval when needed. Prior consent and saved command prefixes never authorize another capture. Discard all frames immediately without display, storage or transmission.

## Permanent GitHub workflow
The owner authorizes pushes of completed milestones only to https://github.com/Karthik751-MR/aegis-mesh.git on origin/main unless the current request withholds a push. Verify both origin URLs, branch and repository-local GitHub noreply author and committer email before publishing. Use existing authentication or interactive gh login and approved host execution if isolated. Never expose credentials.

1. Review relevant code, run applicable automated tests, lint, type checks and production build.
2. Update relevant docs and docs/PROGRESS.md. Inspect changes and outgoing history for secrets, private data, unrelated files and generated artifacts.
3. Commit meaningful verified work using feat:, fix:, docs:, test:, refactor:, perf:, chore:, build: or ci:. Never manufacture contribution activity.
4. Fetch and reconcile divergent work safely, preserving both histories. Never force push, delete remote branches or rewrite published history. Do not publish broken, incomplete or unverified milestones.
5. Push completed commits to origin/main and verify the remote contains the local commit with a fresh fetch and ancestry check.
6. Report repository URL, branch, commit hash and message, push status, remote verification and working tree status for every milestone.

## PostgreSQL conventions
Core owns synchronous SQLAlchemy units of work. Use a worker thread for blocking API operations. Validate untrusted skill bytes before writing. Scope every skill query to the authenticated owner once authentication exists. Keep any additional mutation endpoints closed until corresponding controls exist.

Use rootless Podman and loopback bindings for local PostgreSQL. Request scoped host execution when isolated. Keep bootstrap, migration and runtime credentials separate and out of Git and logs. Never target development or external data for destructive tests. Use explicit Alembic revisions, review generated SQL, constraints and grants, and run make test-db alongside make check. No automatic migrations on API startup, schema resets or ORM create_all.

## Authentication conventions
Use Core's persisted opaque cookie sessions, request-scoped principal and permission checks. Never trust client roles or owner IDs. Keep owner filtering even for administrators. Preserve explicit Origin and CSRF header checks on all browser mutations. Never expose secrets through logs, validation details, URLs, screenshots or environment dumps. No real personal data in fixtures. Use the interactive admin command only for an explicitly requested account.

Run make check, make test-db and make test-auth sequentially for identity changes. Browser test ports are shared. Use fresh rootless Podman test instances for all account writes, migrations and outage tests. Never run browser account tests against development data. Follow docs/AUTHENTICATION.md.

## Phase 2C governance
Read docs/GOVERNANCE.md before adding capabilities. Keep the closed registry, evaluator and persistent state in Core. Resolve ownership and live permissions on the backend. Add new action IDs deliberately and migrate material rule changes. Keep simulations read-only. Never expose internal consumption over HTTP or use approval as personal consent. Limit governance refusal paths to audit and lifecycle writes. Run make test-governance with disposable Podman, plus make check, make test-db and make test-auth sequentially. Browser screenshots require explicit opt-in.

## Phase 03A inference
Read docs/AI_RUNTIME.md and docs/AI_BENCHMARKS.md. Preserve local-only inference in Core, literal loopback targets, pinned model identity, bounded execution and policy checks before provider calls. Treat output as inert text. Never store prompt or response bodies in audit or logs. No downloads during startup or routine tests. Keep runtime assets under ignored .aegis/ai. Use make test-ai for isolated tests. Keep host-only make ai-smoke, make ai-benchmark and make test-ai-live separate and label actual and simulated results. Do not stop unrelated user services.

## Phase 03B.1 evaluation
Read docs/AEGIS_BENCHMARK.md and docs/BENCHMARK_METHODOLOGY.md. Preserve v1 bytes and prompt version. Keep private final materials and raw outputs under ignored .aegis/evaluation. Never commit private answers or send them to providers. Use development for routine work, reserve validation for authorized comparisons and final for locked evaluation. Run make benchmark-validate and make test-benchmark. Real smoke and baseline are separate authorized host operations. Preserve the checkpoint and count failures. Keep evaluation-only simulations isolated from operational code.

## Phase 03B.2B comparative evaluation
Read docs/MODEL_COMPARISON.md and docs/LANGUAGE_MODEL_EVALUATION.md. Preserve the pinned two-model registry and the 0.5B default. Keep downloads manual, model switching explicit and service control local to the managed runtime. Never evict an unrelated runner. Preserve the E1/F1 development pairing, prompt 1.1, evaluator 1.1 and private checkpoints. Run make benchmark-audit and make test-benchmark offline from inference. Real benchmark-model-smoke and benchmark-model require separate authorization. Only reviewed sanitized development summaries belong in Git.

## Phase 03B.4A verification
Keep deterministic comparison, bounded search and simulation in Core. Read docs/STATE_REPRESENTATION.md, docs/SEMANTIC_VERIFICATION.md and docs/RECOVERY_ALGORITHMS.md before editing transitions. Keep production planning independent of benchmark answers and evaluator code. Require live policy checks for API calls. Never interpret predicted state as external success. Run make test-recovery with disposable PostgreSQL. Use make benchmark-hybrid only for explicit private F1 replay and keep raw records ignored.

## Phase 03B.4B playground
Read docs/RECOVERY_PLAYGROUND.md and docs/DEMONSTRATION_GUIDE.md. Keep all observations synthetic and bounded in memory. Core owns comparison, planning, proposal validation and simulation. Preserve per-step authorization, version invalidation, cancellation and distinct historical and live labels. Run make test-playground and make test-playground-e2e sequentially with disposable PostgreSQL. Keep make test-playground-live and synthetic screenshot capture separate and explicitly authorized. Never log model bodies.

## Frontend quality since Phase 03B.4C
For each frontend milestone read docs/DESIGN_SYSTEM.md and docs/VISUAL_TESTING.md. Capture affected pages before and after changes with synthetic fixtures only and explicit screenshot authorization. Inspect actual rendered images, computed contrast, keyboard focus, both themes, narrow screens and browser zoom. Extend coverage for changed interactions. Run make test-accessibility and make test-visual sequentially alongside applicable browser checks. Review candidate baselines individually and run a clean comparison. Never suppress a real failure or commit raw captures. Record limitations and any unavailable checks.

## Phase 03B.3A camera
Read docs/CAMERA.md. Keep getUserMedia behind a fresh explicit start, Core authorization and personal consent. Video only. Keep pixels and device metadata in Rewind browser memory. Fail closed, release late streams and never auto-resume. Use make test-vision and make benchmark-vision-synthetic with isolated fixtures. Never use physical media in automation. Live browser acceptance requires fresh, device-specific authorization for each session.

## Phase 03B.3B marker vision
Read docs/MARKER_VISION.md and docs/MARKER_BENCHMARK.md. Preserve the local DICT_4X4_50 worker, scoped marker consent and session-only references. Never supply synthetic truth to the detector or include pixels or observations in requests. Test generated images only. Run make generate-markers, make test-rewind, make benchmark-markers and make benchmark-vision-stress separately. Review generated assets and synthetic screenshots. Preserve the benchmark version and distinguish abstentions, incorrect decisions and detection misses. Never treat a missing sighting as proof of absence.

## Phase 03B.3B.1 observation checks
Read docs/OBSERVATION_QUALITY.md, docs/ROBUSTNESS_PROTOCOL.md and docs/ROBUSTNESS_RESULTS.md. Keep the historical renderer and frozen seeds intact. Use development for changes and report coverage with accuracy. Separate provisional research scores from released observations. Require fresh complete evidence for a match. Run make test-observation-quality and make test-vision-robustness. Run marker, print and sustained benchmarks individually on their shared port. Manual acceptance stays in page memory. Never treat a checklist result as camera permission.

## Phase 03B.3C.1 · Visual intelligence
Read docs/VISUAL_INTELLIGENCE.md, docs/VISION_MODELS.md and docs/VISION_EVALUATION.md. Keep research descriptors separate from text pins. No model pull, live inference, crop upload or implicit camera authorization. Preserve user-confirmed browser names. Run make test-multimodal, make test-vision-language, make test-object-registration and make audit-vision-benchmark separately. Use development diagrams only. Keep private seeds, evaluation keys and future raw responses isolated. A simulated answer is never evidence of model performance.

## Phase 03B.3C.2 · Synthetic visual inference

Read docs/VLM.md and docs/VLM_RESULTS.md. Keep the vision pin separate from text selection. Allow only server-generated fixed diagram IDs with live benchmark and generation permissions. Keep uploads, paths, arbitrary prompts, private splits and physical pixels out of this provider. Run make test-vision-inference and make audit-vision-benchmark offline. Real live probe, smoke, grounding and development commands require explicit authorization and the dedicated managed host. Preserve one generation per slot, private checkpoints, pin verification, residency conflicts and negative results. Never auto-pull or evict.

## Phase 03B.3C.2B · Comparative visual evaluation

Read [the protocol](docs/VLM_COMPARISON.md) and [results](docs/VLM_MATCHED.md). Preserve both vision pins and the original evaluator, extension fingerprint, paired order and private attempts. Keep hypotheses, independent pixel evidence and governance separate. Never send a label or scene graph to the model or pixel verifier. Run make test-vlm-comparison and make audit-vlm-comparison offline. Require explicit authorization for make benchmark-vlm-comparison, make test-vision-browser-live and synthetic screenshots. Verify idle residency before switching. No automatic eviction or downloads.

## Phase 03B.3C.3 · Object registration

Read docs/SEMANTIC_REGISTRATION.md, docs/OBJECT_SOURCES.md and docs/OBJECT_EVALUATION.md. Preserve the development photo pins, attribution, independent scoring, manual fallback and session-only human authority. No uploads, physical inputs, private names, references or case answers in inference. Run make test-semantic-registration on disposable PostgreSQL. Only run benchmark-object-identification and test-object-registration-live with explicit authorization for the approved local models and photos. Keep raw checkpoints and screenshots ignored. Use test-object-registration-offline with the runtime genuinely stopped. Never shut down another session.
