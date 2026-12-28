# Local HTTP API

## Implemented in Phase 1
Read-only loopback endpoints under /api/v1 require no credentials. All responses carry X-Request-ID (server UUID) and Cache-Control no-store. The offline-readable OpenAPI specification is at /api/openapi.json. No hosted documentation scripts are needed.

| GET path | Successful JSON contract |
|---|---|
| /health | status equals ok while the application lifespan is active, otherwise 503. No claims about hardware, database or models |
| /info | name, release version string, integer phase (3) and development milestone string (03B.4C) |
| /modules | Array of id, status and available capability strings. Optional status filter accepts partial, planned or unavailable. Core is partial. Ghost, Rewind and Echo are planned. Unavailable is reserved for an implemented but inaccessible module |

Unknown query fields and invalid filters return 422. Error envelopes use code, message and request_id. Invalid hosts return 400. Missing paths return 404. Server failures return 500 without exception details. CORS permits GET for the configured local UI origin. Logs contain event, status and request ID only.

## Full design for later phases
Consult the live Phase 2B table below for account and skill endpoints. The remaining workflow contracts are proposals.
Prefix /api/v1. JSON over loopback, same-origin session cookie and CSRF token for mutations after login. IDs are opaque UUIDs. Use UTC RFC 3339 timestamps. Derive actor from session. Reject unknown fields. Require Idempotency-Key on job creation and execution commands. Repeat identical requests with the original result, reject changed bodies under the same key. Require If-Match with the current task ETag on existing-task mutations except stop.

| Method and path | Request → response |
|---|---|
| GET /health | Public minimal liveness → 200 status |
| POST /sessions, DELETE /sessions/current | Local credentials → 201 session and CSRF token, logout → 204 |
| POST /consents, DELETE /consents/{id} | Scope, purpose, expiry → 201 consent ID, revoke → 204 and stop capture |
| POST /grants | Administrator, actor ID, resource, capability, expiry → 201 grant |
| GET /models | Authorized capability and availability list → 200 |
| POST /skills/validate | Skill document → 200 diagnostics without persistence |
| POST /skills | Reviewed document → 201 skill ID, revision and digest |
| POST /tasks | Skill ID, revision, scoped resource IDs, consent ID where needed → 201 task, state and ETag |
| POST /tasks/{id}/observations | Adapter evidence, timestamp and sequence → 201 snapshot revision |
| POST /tasks/{id}/plans | Snapshot revision and weight profile → 202 job ID, dry run only |
| GET /tasks/{id} | 200 state, revision, job status, current plan steps, cost, reasons and pending approvals |
| POST /tasks/{id}/approvals | Plan digest, scope and decision → 201 expiring decision ID |
| POST /tasks/{id}/execute | Plan and approval IDs → 202 job ID after revalidation |
| POST /tasks/{id}/stop | Empty body → 202 cancellation requested, read task for confirmed stop |
| POST /tasks/{id}/resume | Checkpoint ID → 202 reconciliation and new preview |
| POST /tasks/{id}/rollback | Verified operation IDs → 202 inverse preview requiring separate approval |
| GET /tasks/{id}/events?after=0 | 200 ordered redacted events, next cursor and verification evidence IDs |

Lifecycle follows observing → planning → awaiting_review → guiding or executing → verifying → succeeded. Unexpected evidence returns to planning. Pause, stop and failure remain distinct. Only trusted local readers can confirm effects. Browser evidence is restricted to guidance. A job acknowledgement never certifies completion.

Errors contain code, safe message, request_id and optional field pointers. Use 401 for missing session, 403 for denied action, 404 for invisible resource, 409 for conflicting state or key, 412 for stale revision, 413 for excessive size, 422 for invalid semantics and 503 for unavailable required hardware. On stale preview reload evidence and plan again.

## Phase 2A addition
GET /api/v1/readiness returns HTTP 200 for a successful status observation, including degraded states. Check the boolean ready for persistence-dependent work. No connection details, raw errors or schema identifiers are returned.

| database | schema_status | ready |
|---|---|---|
| unconfigured or unavailable | unknown | false |
| connected | mismatch | false |
| connected | current | true |

The check verifies one expected Alembic head and readable mapped columns. Full schema comparison runs separately. Phase 03B.4C adds milestone to info and updates the advertised Core capabilities. No mutation endpoints are live.

## Phase 2B · Live browser API
This section supersedes the proposed session routes. Use /api/v1 and the [browser request requirements](AUTHENTICATION.md#browser-and-api-boundary). JSON uses snake_case for transport fields. The nested .aegis body retains its own schema. All mutations require an exact Origin and X-Aegis-CSRF header. Session cookies are only issued via Set-Cookie.

| Method and path | Input and successful result |
|---|---|
| POST /auth/register | display_name, email, password. 202 for valid requests including duplicates |
| POST /auth/login | email, password. 204 with rotated cookie |
| GET /auth/me | Current account ID, display name, canonical email, email_verified false, roles and permissions. Guest returns null. Also serves profile retrieval |
| PATCH /users/me | display_name only. Returns updated account |
| POST /users/me/change-password | current_password and password. 204 revokes all sessions |
| POST /auth/logout or /auth/logout-all | Empty JSON object. 204 revokes one or all sessions and clears the cookie |
| GET /auth/sessions | Active sessions with management UUID, current flag, creation, activity and expiry times |
| DELETE /auth/sessions/{session_id} | Revoke an owned session. 204 |
| GET /auth/events | Last 30 own event kinds and timestamps |
| GET /admin/events | Last 50 event kinds and timestamps, administrator plus explicit review permission |
| GET /skills | Latest owned skill summaries |
| POST /skills | Raw revision-one .aegis JSON. 201 with a new local skill_id, revision, name, creation time and body |
| GET /skills/{skill_id} | Latest owned document |
| GET /skills/{skill_id}/revisions | Owned revision documents in ascending order |
| POST /skills/{skill_id}/revisions | Full validated next document with matching local skillId and unchanged history prefix. 201 with stored revision |

A new local ID on import prevents UUID collisions revealing another owner's procedures. Use the returned body for edits. Authentication failure returns 401, authorization or CSRF rejection 403, missing or foreign resource 404, conflicting revision 409, oversized or unbounded body 413, inappropriate media type 415, invalid fields 422, throttling 429 and unavailable storage 503. Responses retain the public error envelope and no-store policy.

## Phase 2C · Live governance API
Prefix /api/v1/governance. All routes require the Phase 2B cookie. Send JSON with exact Origin and X-Aegis-CSRF on every mutation. List queries for version history, requests, consents and events take offset ≥ 0 and limit 1–100 (default 25). Timestamps are UTC. See [scope and lifecycle](GOVERNANCE.md).

| Route | Contract |
|---|---|
| GET /policies | Current rules, limits and versions |
| GET /policies/{action} | Newest first, including compiled v1 |
| POST /policies | Create first override for registered action with action, enabled, max_count, password and expected_version 1. Returns 201 |
| PATCH /policies/{action} | Same fields except action. Current expected_version required. Appends revision |
| POST /requests | action is ghost.observe, rewind.camera or core.review_draft. Only the last requires skill_id. Returns 201 with scoped summary |
| GET /requests | view=mine or inbox for assigned authorized review |
| GET /requests/{key} | Current scope, actor, reviewer, status, consent, deadlines and verdict |
| POST /requests/{key}/{operation} | approve, reject or cancel with an empty JSON object |
| GET /consents | Personal choice history as request summaries |
| POST /consents | request_id, decision of grant or deny and optional mode once or session |
| POST /consents/{key}/revoke | Request UUID and empty JSON object |
| GET /events | Personal events by default, optional correlation_id filter. system=true requires administrator and events.review |
| POST /simulate | action, optional count 1–1000 and condition normal, foreign, unscoped, revoked, expired, changed, approved or consented. Returns synthetic scenario, policy and verdict with executed false |

Read operations can materialize expired or invalid requests. A verdict includes decision, reason, explanation and all missing requirements. Hidden resources return 404, prohibited decisions 403, stale or terminal changes and missing independent reviewers 409, invalid bodies 422 and unavailable storage 503. The API issues no executable capability. Simulated DENY is a successful evaluation. Unavailable adapters cannot execute even after consent.

## Phase 03A · Local AI

All routes use /api/v1/ai, the existing cookie and role checks. POST requires JSON, exact Origin and X-Aegis-CSRF. No arbitrary provider options or destinations.

| Method and route | Request and response |
|---|---|
| GET /status | Authenticated approved inventory, version, UTC check time, configured limits, capabilities, installed sizes, digests and loaded state. Empty list if absent |
| GET /diagnostics | Administrator. Host counters, model memory and processor placement. Null for missing measurements |
| POST /generate | Operator or administrator. Required text. Optional model qwen2.5:0.5b (default) or qwen2.5:7b, purpose synthetic and positive integer max_tokens within configured ceiling |
| POST /benchmark | Administrator. Fixed task fact, steps, compare, json or error. Same response schema as generate. JSON task must satisfy the closed misplaced pair schema |

Generation returns request_id matching X-Request-ID, provider, model, digest, inert output, reason, input_tokens, output_tokens, load_ms, generation_ms, first_token_ms, elapsed_ms and tokens_per_second. Unreported provider metrics are null. The adapter measures elapsed time through response assembly and the first nonempty chunk. The browser receives one validated JSON response. Abort the HTTP request to cancel. A detected disconnect is recorded as cancelled (499).

401 and 403 protect access. Input violations return 413 or 422. Saturation returns 429. Invalid or excessive provider responses return 502. Disabled service, offline runtime, model absence, unapproved digest, insufficient memory and database failure return 503 with a safe code. Deadline expiry returns 504. No automatic generation retries. See [runtime guide](AI_RUNTIME.md).

## Phase 03B.1 · Development experiments

Under /api/v1/ai, all operations require the benchmark and generation gates. POST uses the existing Origin and CSRF checks. No upload, arbitrary prompt or destination. See the [run guide](AEGIS_BENCHMARK.md).

| Route | Contract |
|---|---|
| POST /runs | Closed options default to v1 development, approved model, all categories and difficulties, 1 trial, seed 42 and limit 96. Returns id, created, options, attempted, total and optional failure |
| POST /runs/{key} | Requires model inventory access. Body contains integer offset matching attempted. Advances one slot and returns updated summary. Provider failures are persisted. Stale or active requests return 409 |
| GET /runs | Requires diagnostics access. Latest 50 owner or shared CLI development summaries |
| GET /runs/{key} | Same access. Returns run and metrics, or a JSON string containing an export with format=json, csv or md |

Unknown owner-local IDs return 404. Denials prevent scheduling. Abort the active request to stop and fetch history to reconcile. Synthetic answers remain inert. The isolated CLI uses a separate internal artifact root.

## Phase 03B.2A

GET /api/v1/ai/runs/{key} adds analysis with aligned diagnostic lists, explicit ratios, token totals and pooled timings. Run details include evaluator and prompt versions. Development reads rescore in memory. Supplying against as a second UUID with format requests a paired export. Both IDs must pass identical owner or shared CLI access checks. Incompatible or incomplete comparisons return 409. Options include a nullable profile. B1 through F1 require the isolated harness and fixed development settings. Browser starts with elevated profiles are denied. Historical evaluator 1.0 checkpoints remain readable. Start a new run instead of appending 1.1 grades to an old partial run.

## Phase 03B.2B

Inventory lists installed approved tags in default-first order, with family, digest, parameters, quantization, installed size, capabilities and loaded state. Administrator diagnostics identify the single loaded approved model or return null if unavailable or ambiguous. The generate and run contracts accept only the two pinned model identifiers. A different resident model returns 429 model_in_use on generation. No model installation or force-unload endpoint. F1 requires 7B and the isolated full development protocol. A cross-model paired export requires matching schedule, input, references, decoder mode, settings, runtime and evaluator. Selection cannot grant a permission or alter policy.

## Synthetic recovery

Five POST routes under /api/v1/recovery require an authenticated operator or administrator with governance.own, enabled core.recovery, exact UI Origin, X-Aegis-CSRF value 1 and application/json. The body contains state and optionally weights, limits and preview_adapter. Only simulate, verify and evaluate require and accept a proposal array. No owner, role, policy, consent, skill handle or execution field is accepted. All state is request-local.

| Route | Response |
|---|---|
| /compare | Correct IDs and discrepancies with evidence |
| /simulate | Original replay, no search or recommendation |
| /verify | Original verdict with independently checked alternative and cost comparison |
| /plan | Independently generated candidate and permitted recommendation |
| /evaluate | Same paired analysis as verify for explicit selection |

Example for /evaluate

```json
{
  "state": {
    "kind": "board", "task_id": "example", "state_id": "observation", "version": 1,
    "expected": [{"id": "A"}, {"id": "B"}],
    "observed": [{"id": "B"}, {"id": "A"}]
  },
  "proposal": [{"type": "ROTATE", "slot": 1, "delta": 1}]
}
```

The original fails GOAL_NOT_REACHED. Under baseline simulation policy the deterministic recommendation is SWAP 1 2. Reports carry simulation_only, initial differences, original and deterministic checks where requested, source, recommendation, permission, search status and visited state count. Each check includes actions, effects, semantic and combined status, predicted state, remaining comparison, policy decision and cost. See [verification semantics](SEMANTIC_VERIFICATION.md) and local OpenAPI for field definitions.

Requests are limited to 8,192 bytes, 32 entities, 128 actions and the [search ceilings](RECOVERY_ALGORITHMS.md). Duplicate object keys and invalid structures fail with 422. Other failures include 401 for invalid session, 403 for scope or policy, 413 for size, 415 for content type, 429 for saturated simulation slots, 499 for disconnect, 503 for unavailable storage and 504 for the two-second worker deadline. Search exhaustion within a valid request is a typed result. No retry or execution is implied.

## Playground proposals

POST `/api/v1/ai/recovery` accepts a closed object with `state` and optional pinned `model` (default qwen2.5:7b here only). Requires the standard mutation headers, authenticated session, core.recovery and core.generate. Only known binary boards with matching unique A–P identifiers, no empty slots and no explicit edges qualify. The prompt contains target, observation, locks and action conventions. No reference solution is supplied.

The response contains the original inert `answer`, `structure` (valid, invalid or incomplete) and nullable `proposal`. Normal completion and at most 32 schema-valid swap or flip strings are required for translation. A valid empty array differs from null. Use recovery/evaluate for independent semantics, cost and permission checks. Existing inference timeouts and structured errors apply. Invalid board requests return 422. No endpoint applies changes outside simulation.

## Rewind preview · 03B.3A

Authenticated same-origin JSON POST under `/api/v1/rewind/preview/`. Send X-Aegis-CSRF header value 1. The 8192-byte bound, unique keys, closed bodies and redacted errors apply.

| Path suffix | Body | 200 result |
| --- | --- | --- |
| start | attempt (new UUIDv4), consent (strict true) | ticket (UUID), remaining_ms (positive integer) |
| check | attempt, ticket | same ticket and remaining_ms, no renewal |
| stop | attempt, ticket | JSON null after closing an active consent |

Core binds actor, login session, attempt, action and policy versions. Start is throttled. Refuse on missing authentication (401), policy or consent failure (403), unavailable scope (404), invalid input (422), throttling (429) or service outage (503). Treat every failed or malformed authorization response as terminal. No media endpoint exists. See [lifecycle](CAMERA.md).

## Marker scope · 03B.3B

All three preview bodies additionally accept an optional strict boolean `analysis`, default false. True on start requests a dedicated rewind.markers grant for local tracking and in-memory reference comparison. It requires fresh consent. Send the identical scope on check and stop. Cross-scope ticket use returns 404. The lease response and preview-only requests are unchanged. No upload, storage, observation or planning endpoint was added.

## Observation reliability · 03B.3B.1

The info milestone is 03B.3B.1. Existing marker authorization remains unchanged. Signal, Evidence, comparisons and manual checklist answers are browser-local types with no API serialization, uploads or server persistence.

## 03B.3C.1 · Visual readiness

GET /api/v1/ai/vision/catalog returns research-only descriptors with advertised capabilities, download MB, estimated MiB and null measured MiB under core.models. GET /api/v1/ai/vision/diagram/{index} accepts development indices 0–20 under core.generate and core.benchmark. It returns synthetic drawing instructions, question, simulated reply and scorer verdict. Both routes are read-only, independent of Ollama and require an authenticated principal. These original routes accept no image fields or private split requests. See [purpose boundaries](VISUAL_INTELLIGENCE.md).

## Phase 03B.3C.2 · Synthetic visual inference

Under /api/v1/ai/vision all three operations require authenticated administrator benchmark and generation permissions.

- GET /status checks the local 2B installation, capabilities, digest, version, size, conflict and resident bytes. Missing or mismatched models fail closed.
- GET /preview/{index} returns a no-store PNG for zero-based development 0–20 or suite=grounding 0–11.
- POST /evaluate requires the normal Origin and CSRF headers. Example body `{"model":"qwen3-vl:2b-instruct-q4_K_M","suite":"development","index":0,"variant":"C"}`. Development accepts A/B/C. Fixed smoke and image-free control accept 0–5 and grounding 0–11 with C only. The independent live installation probe accepts only suite=live, index=0, variant=C. All extra fields fail validation. Response includes request ID, trial, verified installation, image hash or null, original inert text, nullable strict parse, verdict, termination and timing fields. Invalid model JSON is a measured invalid verdict. Authentication, denial, stale result, invalid input, occupancy, provider failure and timeout return 401/403/409/422/429/502 or 503/504 respectively. No validation or final routes.

## Phase 03B.3C.2B · Comparative visual evaluation

GET /api/v1/ai/vision/status accepts a model query restricted to the pinned 2B (default) or 4B Q4_K_M instruction tag. POST /api/v1/ai/vision/evaluate uses the original body and guards. B/E require 2B and D/F require 4B. Development indices 0–20, extension 0–59, grounding 0–11 and image-free control 0–5 support these four arms. Legacy A and C availability is unchanged. Optional boolean comparison selects short keep-alive on the reference arm. D/E/F always use eight seconds. No caller prompt, image, path or permission fields.

For E/F, raw contains the original inert hypothesis JSON, hypothesis has answer and visibility, decision contains evidence, status, governance, explanation and a nullable supported answer. Parsed is the final Reply or null if invalid. E/F evidence fields include foreground pixel occupancy, object descriptions, state and optional independent fact. Combined runs have null hypothesis and decision and their parsed field remains the model suggestion. A benchmark verdict never grants permission.

## Phase 03B.3C.3 · Approved development evidence

Both routes require the existing authenticated Core benchmark and generation policy. The standard mutation headers apply to POST. Inputs never include a user name for the object or any image data.

- `GET /api/v1/ai/vision/objects/{fixture}` returns a no-store PNG. Slots 0–27 are pinned [photos](OBJECT_SOURCES.md), 28–29 are generated controls. Optional view is plain, tag or masked. Optional x, y and size are whole percentages of the original side, defaulting to 0, 0 and 100. Size is 25–100. Both ends must stay inside.
- `POST /api/v1/ai/vision/identify` accepts the strict ObjectEvidence contract. Required fields are source (development-v1), fixture, view, crop, marker (0–45 or null), nonnegative frame and revision, observed_ms (Unix milliseconds less than five seconds old, at most one second ahead), correlation (32 lowercase hex digits) and model (one of the two pinned vision tags). Extra fields are rejected. Response includes request_id, echoed evidence, crop width and height, size-based quality, image_sha256, verified installation, warm state, timings, termination reason and nullable hypothesis. Category, feature and status (suggested, uncertain or unknown) are inert. No registration endpoint exists.

Malformed requests use 422. Stale responses use 409, busy conflicts 429 and unavailable runtime or memory 503. Standard 401 and 403 protections apply. [Review lifecycle](SEMANTIC_REGISTRATION.md).
