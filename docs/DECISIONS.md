# Architecture decisions
Accepted for planning on 2026-12-22. Revisit through a dated entry with evidence.

| ID | Choice and reason | Review trigger |
|---|---|---|
| 01 | Four modules in one process keep policy and state transitions consistent and simplify local operation | Measured isolation or latency issue |
| 02 | Core owns typed facts and action validation. Providers propose only, so deterministic workflows survive outages | New domain cannot represent its evidence |
| 03 | PostgreSQL from Phase 2 supports concurrent intent and audit records. Native setup avoids mandatory container tooling | Fedora installation experiment fails |
| 04 | Closed JSON skills separate portable intent from local authority. No executable extensions | New action requires reviewed schema revision |
| 05 | Bounded Dijkstra for small graphs and explicitly approximate schedules for large tasks limit search cost | Oracle mismatches or latency budget exceeded |
| 06 | Human guidance for browser and board, scoped writes only for Echo, because physical and page changes need independent evidence | Additional execution scope explicitly authorized |
| 07 | Use an operation journal plus snapshots instead of full event replay. External effects need reconciliation regardless of database transaction | Replay required for audit or research |

## Phase 1 · 2026-12-22
- 08. Fedora Linux is primary per developer correction. Windows remains a portability goal. Use project-local pyenv 3.12.14 and an isolated root .venv. The supervisor uses POSIX process groups.
- 09. Use pnpm 12.3.4 exclusively. TypeScript 7 failed with typescript-eslint 8.76.0. TypeScript 6.0.3 passed lint and type checks.
- 10. Validate JSON at the UI boundary and hide stale capabilities on connection failure. Use OpenAPI JSON directly to keep API documentation independent of a CDN.

## Phase 2A · 2026-12-22
- 11. Revise decision 03 after confirming Fedora rootless Podman works with host approval. Use PostgreSQL 17 with a persistent volume and loopback binding. External PostgreSQL remains supported. No system service installation.
- 12. Synchronous SQLAlchemy 2 and Psycopg 3 keep transaction, migration and test semantics consistent. FastAPI runs the synchronous readiness route in its worker pool. Revisit if measured concurrency warrants an async stack.
- 13. Split Phase 2 into persistence and later authentication/governance. Bring inert skill revision storage forward from Phase 3 to validate ownership and concurrency now. Defer resource binding, execution and review. Keep Core as sole owner.
- 14. Keep Phase 1 shell release metadata and health contract stable. Expose separate persistence readiness. The shell stays useful during database outages. PostgreSQL 17 is compatible with [pgvector](https://github.com/pgvector/pgvector), but dimensions, distance metric and workload are undefined. No extension, vectors or indexes installed.

## Phase 2B · 2026-12-22
- 15. Use a host-only opaque cookie and persisted session digest. Immediate server revocation and cross-restart continuity fit the modular monolith. No JWTs or browser credential storage.
- 16. For JSON browser APIs use the OWASP custom request header technique with exact Origin and restricted credentialed CORS. This replaces the proposed synchronizer token. No HTML form submissions to the API.
- 17. Extend users and the three existing roles. Preserve disabled legacy owners. Default new viewers may manage their own inert drafts. Administrator event review adds no access to other owners' skills. Advanced approvals remain deferred.
- 18. Canonicalize mailbox case and return the same 202 on duplicates. The unique constraint and atomic conflict handling prevent takeover through duplicate enrollment. No email verification is inferred.
- 19. Keep the overview public for diagnostic access. Protect dashboard, account, security, library and review pages. A local UUID per new import prevents global portable IDs acting as an ownership probe.

## Phase 2C · 2026-12-22
- 20. Keep the mandatory registry in Core and version only bounded action overrides. Disabling means deny. Adding capabilities requires code review.
- 21. Use a single request row for assignment and decision, a separate owner choice and append-only events. Serialize transitions with PostgreSQL locks. Re-evaluate at use and on inspection without resubmission.
- 22. Use an inert, private draft review receipt for real independent review. The reviewer sees identifiers only. Device proposals can record explicit choices while adapters remain unavailable.
- 23. Run simulations through the same evaluator with synthetic viewer facts. Keep consumption internal and never infer execution from a verdict.

## Phase 03A · 2026-12-22
- 24. Use a private transient user service on loopback 11435 with an isolated model store, cloud disabled and a pinned tag and digest. Preserve standard-port installations.
- 25. Promote the locked HTTPX client to runtime use. Bound the whole generation, consume streaming data internally and return a validated response. An initial cold timeout motivated a 90-second ceiling.
- 26. Seed explicit permissions in revision 0004. Record metadata-only authorization and outcome separately to release SQL locks before local compute.
- 27. Run real smoke and benchmark requests through isolated authenticated FastAPI with synthetic accounts. Measure task correctness independently from schema validity and HTTP success.

## Phase 03B.1 · 2026-12-22
- 28. Extend the existing authenticated benchmark harness. One guarded request advances one slot. This bounds authorization lifetime and supports browser cancellation without background credentials.
- 29. Store synthetic research checkpoints locally with owner isolation and read-only shared CLI baselines. Portable experiments need no additional PostgreSQL grants or migration. Revisit for multiple workers, distributed research or retention requirements.
- 30. Freeze the dataset with split digests. Keep final bytes private. Grade exact contracts and simulations independently of runtime success. Withhold automatic credit from free explanations.

## Phase 03B.2A · 2026-12-22
- 31. Keep the increased output budget and schema selector inside Core's isolated development protocol. The existing authentication, per-attempt authorization and API size limits remain in force.
- 32. Preserve v1 bytes, original prompts and stored measurements. Rescore development comparisons with evaluator 1.1 and record termination separately from the independent grade.
- 33. Publish only sanitized per-case diagnostic evidence and aggregates. Keep raw synthetic answers and paired exports in ignored local storage. Retain E as a research reference given its measured limitations.

## Phase 03B.2B · 2026-12-22
- 34. Keep two pinned identities in Core's Ollama adapter and prefer explicit selection. Avoid eviction by refusing generation while another model is resident. Use managed idle expiry. No new API administration privileges.
- 35. Reuse E1 unchanged for F1 except model. Preserve failed slots, require paired inputs and publish sanitized summaries only.
- 36. Retain the 0.5B default. The 7B candidate improved 16 net cases but missed the accuracy target and proposed an unsafe fictional transfer. All proposals remain untrusted.

## Phase 03B.4A · Verify meaning before adding perception

Prioritize deterministic checking before vision because valid JSON failed substantive F tasks. Keep a narrow immutable projection inside Core and one new account-scoped simulation rule. Reuse the existing permission, policy store and redacted audit. No schema migration or dependency change is needed. Select only replayed, permitted plans. Use cycle-equivalent swaps and unit-cost bounded BFS with explicit incomplete status. Defer generalized weighted optimization. Replay F without new inference and exclude cases without formal transition inputs. Reserve the graphical playground for 03B.4B.

## Phase 03B.4B

Use a private Core route and in-memory React snapshots. Plan already returns comparison, so one debounced request covers both. Preserve procedure display order across canonical backend sorting. Re-evaluate before each single simulated transition. Keep structured board inference behind both recovery and generation gates. Only this explicit analysis defaults to 7B. Keep the historical example available without a model. No new dependency, module, migration or execution permission.

## Phase 03B.4C · Paired theme tokens and rendered review

Keep the existing shell and four modules. Pair opaque semantic surfaces with their own ink and map Tailwind utilities into this same theme. Keep release version and research milestone separate. Derive dashboard values from authorized endpoints. Share runtime inventory across views and wait for provider-managed unload on a model conflict. The browser cannot determine ownership of an unrelated runner. No unload endpoint or automatic retry was added.

Use development-only @axe-core/playwright and reviewed Linux Playwright baselines. Keep these gates separate from the container-independent check because they require isolated PostgreSQL. A computed contrast assertion also covers SVG strokes. Inspect visible pixels before accepting a baseline.

## 03B.3A · Browser-local preview

Choose video-only browser capture and bounded canvas readback. This avoids backend device permissions and new packages. Core authorizes a random attempt using existing governance rows and a new closed action. No stored rule changed and no schema migration is needed. Keep the existing camera policy as an additional gate. The browser owns track release and device binding. See [limits and timing](CAMERA.md).

## 03B.3B · Printed identities and temporary comparisons

Use the verified OpenCV.js 4.12.0-release.1 build in a dedicated worker. Keep the existing small diagnostic raster separate. Accept the measured bundle and worker memory costs only on explicit marker starts. Use four current anchors, bounded identity history and circular angle differences. Store only stable structured poses in memory. Retain continuous coordinates and report uncertainty. A new marker action binds existing gate versions without modifying stored policy definitions or tables. No migration, frame endpoint or physical recovery contract is introduced.

## 03B.3B.1 · Separate recognition from verification

Retain the pinned detector and full resolution. Stretch only a measurable bright low-span crop once before decoding. This recovered the historical six-marker dropout without an extra worker pass. Treat enhanced poses as provisional. A complete fresh calibrated comparison is required for an observed match. Missing, stale and near-limit evidence blocks release even when part of the scene is stable. Keep print acceptance manual, ephemeral and separate from Core consent. No additional packages, services, model assets or schema changes. See [trade-offs](ROBUSTNESS_RESULTS.md).

## 03B.3C.1 · Visual readiness before inference

Keep one Runtime and the existing pinned text adapter. A research descriptor carries advertised capabilities only. Narrow existing read permissions for fixed diagram exercises and explicitly deny image inference. Manual associations join session marker IDs at display time, so a rename cannot mutate geometry. Use 2B Qwen3-VL Instruct Q4_K_M as the first proposed trial under future approval. See [selection and uncertainties](VISION_MODELS.md). No schema migration or new executable governance grant.

## Phase 03B.3C.2 · Synthetic visual inference

Reuse the bounded Ollama adapter and existing benchmark guard for one pinned synthetic-only model. Render trusted Diagram v1 SVG into PNG server-side so the preview and provider share the exact rasterization. Separate deterministic grading from decoding and from operational verification. A constrained schema improved structural validity while still permitting wrong or unsupported answers. [Evidence](VLM.md) rules out using this model for autonomous correction.

## Phase 03B.3C.2B · Comparative visual evaluation

Keep two verified vision pins in Core, separate from text selection. Treat the answer and visibility as a hypothesis. Derive diagram evidence from the exact provider PNG and the visible question. Keep policy independent and preserve the baseline to expose costs of requiring agreement. The [paired study](VLM_COMPARISON.md) found that agreement withheld many correct pixel answers. No change to the four modules, persisted rules, schema or execution authority.

## Phase 03B.3C.3 · Separate marker observations, categories and instances

Core resolves immutable public development sources. Rewind uses OpenCV observations to gate session associations, then compares category language locally. A marker locates a tag and supplies no object extent. The synthetic scene supplies a separate photo plane with an explicit crop preview. A fixed source allows bounded inference without browser pixel transport. Confirmation belongs to the person, including corrections and resolutions of suspected conflicts. Retaining geometric references during identity review keeps displacement evidence independent of a model error. See [object registration](SEMANTIC_REGISTRATION.md).
