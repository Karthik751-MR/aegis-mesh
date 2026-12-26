# Proposed modular monolith
One local application process owns policy and transactions. Serve built assets on the same loopback origin. Use a development proxy during UI work. Run bounded jobs outside the request loop, serialize mutations per task and persist intent before external effects. Restart by reconciling unfinished jobs. No broker required.

```mermaid
flowchart LR
  UI[Core web interface] --> C[Aegis Core]
  C --> G[Aegis Ghost]
  C --> R[Aegis Rewind]
  C --> E[Aegis Echo]
  G --> B[Consenting demo tab]
  R --> V[Overhead camera]
  E --> W[Authorized workspace]
  C --> DB[(PostgreSQL)]
  C --> M[Optional local providers]
```

Arrows indicate calls. Observations return through typed ports. Only Core owns the run lifecycle. Adapters depend on Core contracts, never on each other. A composition root injects implementations. The database and optional inference runtime are infrastructure.

## Repository map
Only the first three entries exist in Phase 0. Create other paths with their first working contents.

```text
AGENTS.md
README.md
docs/                       design, schemas/, examples/
backend/src/aegis/
  core/                     domain, policy, planning, providers, ports
  ghost/                    semantic browser adapter
  rewind/                   calibration and board adapter
  echo/                     restricted file adapter
  infra/                    persistence, configuration, logs
  api/                      HTTP transport and wiring
backend/migrations/         Alembic revisions
frontend/src/               Core shell, shared controls, feature views
extension/                  Ghost browser client
tests/                      unit, integration, browser, fixtures
research/                   scenario manifests, baselines, raw results
```

## Interface
Overview leads to the active task, observed difference and next safe action. Ghost, Rewind and Echo have dedicated views. Skill Library, Recovery History, Model Management, Governance and Settings belong to Core. Show only available operations. Use navy and graphite with restrained cyan and emerald, paired light tokens, text plus icons, keyboard focus, reduced motion and announced status. Preserve the stop control at narrow widths. Show empty, loading, offline and failure states with a recovery action. Explain decisions using evidence and policy reasons.

Use HTTP polling with sequence cursors first. Add authenticated WebSockets only if measured latency warrants it. Keep raw frames local to Rewind and raw documents local to Echo.

## Phase 1 implementation
The repository now contains the root Makefile, scripts/dev.py, pyproject.toml, requirements.lock, backend/src/aegis/config.py and api/app.py, tests/test_api.py and frontend. Remaining domain adapters, persistence, extension and research harness are deferred.

Vite proxies /api to the local FastAPI factory. Pydantic declares transport models and generates OpenAPI. The TypeScript client validates these small shared contracts with Zod. Update both sides together. TanStack Query polls every five seconds while active, applies a three-second timeout per request and retries transport failure once after 400 ms. Invalid payloads stop that attempt immediately. Until all responses validate the UI withholds live capability status.

React Router maps the nine destinations and a separate Core detail view. App.tsx owns navigation, preview content and local theme preference. main.tsx provides query context and the render boundary. Mesh.tsx and public/mark.svg supply original vector art. The local shadcn button is adapted from the New York registry for native buttons. Tailwind utilities and theme variables share style.css. Unit tests live beside the UI and Playwright tests in frontend/e2e.

## Phase 2A implementation
Persistence now lives under backend/src/aegis/core/db. Core validates skill bytes in core/skills.py. Central settings supply the API lifespan with a lazily connected pool. The synchronous readiness endpoint runs in a worker thread. Settings polls it independently from shell liveness, so database outages do not hide the module directory. Alembic revisions live under backend/migrations and separate PostgreSQL integration tests under db_tests.

## Phase 2B · Core identity
The composition root in api/app.py configures exact-origin CORS, mutation checks and safe response handling. api/accounts.py declares public schemas and dependencies, core/auth.py owns credentials, session policy, permission resolution and authentication events. SQLAlchemy sessions use function-scoped dependencies so writes commit before a successful response. Denied requests roll back changes before recording a separate security event. Role permissions and sessions share the existing PostgreSQL store. No new functional module or external service.

React uses account.ts for identity state, response validation, safe redirects and cross-tab invalidation. Account.tsx owns the entry forms and checks access before mounting protected pages. Public overview, preview modules and Settings remain available. Personal data is never put into theme storage. See [account guide](AUTHENTICATION.md).

## Phase 2C · Core governance
The [governance contract](GOVERNANCE.md) connects api/governance.py to core/governance.py and the pure registry in core/policy.py. The HTTP layer reuses the account principal, function-scoped transaction, CSRF middleware and safe error handler. Existing skill endpoints use Core decisions before returning or saving owner-filtered content. Denied governance decisions can commit their own audit and terminal state changes. Ordinary storage failures roll back. Future modules must keep proposal, permission, consumption and verification separate.

React mounts Governance.tsx only after identity validation. governance.ts validates live data with Zod and scopes cached responses by account. The simulator only posts fictional facts. The authenticated views use separate request, consent, policy and event routes.

## Phase 03A · Local inference
Core owns the typed Provider interface, Runtime resource limits, Ollama adapter and optional hardware sampler. Only the composition root constructs a client. Connection pools open lazily and close with FastAPI. Synthetic prompts reach api/inference.py after Origin and CSRF checks. The worker-thread dependency authenticates the cookie and commits the policy decision before asynchronous HTTP. No database transaction remains open while waiting for the provider. Completion, cancellation or failure is audited in a short separate transaction.

```mermaid
flowchart LR
  UI[Model Management] --> API[Authenticated FastAPI]
  API --> G[Core session and policy check]
  G --> DB[(PostgreSQL)]
  G --> R[Core resource limits]
  R --> P[Provider contract]
  P --> O[Loopback Ollama]
  O --> V[Validate bounded response]
  V --> DB
  V --> UI
```

HTTPX consumes NDJSON internally and closes streams on cancellation. No browser raw proxy or model management endpoint exists. The other three modules have no model access path. See [runtime operations](AI_RUNTIME.md).

## Deterministic verification inside Core

The recovery package is an internal Core library. The four functional modules remain unchanged. Authenticated requests resolve account scope and live policies in a short transaction before bounded worker simulation. No job, skill revision or execution record is created. The [synthetic projections](STATE_REPRESENTATION.md) separate future adapter evidence from Core predicates. A development-only script translates frozen model proposals to the same typed API used by the planner. Dependency direction prevents the production engine from using the benchmark oracle.

```mermaid
flowchart LR
  HTTP[Authenticated preview] --> Core[Core verification]
  G[Offline F replay] --> Core
  Core --> Policy[Core policy evaluator]
  Core --> Sim[Core simulated transitions]
  Core --> Report[Evidence and recommendation]
  Report --> G
  G --> Oracle[Independent research scoring]
```

## Phase 03B.4B · Recovery Playground

The [interactive workspace](RECOVERY_PLAYGROUND.md) loads on demand within Core's authenticated shell. React manages synthetic observations, history and rendering. The existing plan, evaluate and simulate endpoints provide all recovery decisions. The optional AI route translates a closed board request into a constrained local prompt. The development replay and live route share a parser in Core without importing evaluation code into production.

## Implemented Rewind boundary · 03B.3A

Rewind runs in the existing React client. Browser video or generated canvas → latest-frame sampler → bounded region analysis → local diagnostics. Core provides authenticated preview decisions through the existing FastAPI and synchronous database units of work. See [camera design](CAMERA.md). Calibration and physical recovery remain planned.

## 03B.3B · Rewind marker processing

The camera controller optionally feeds VisionSession a local image. A worker decodes pixels with OpenCV.js. SpatialTracker validates the current plane and tracks identities. The React view owns session references and presents measured discrepancies. [Vision components](MARKER_VISION.md) stay within Rewind. Core governs access and remains the sole future planner and independent verifier.

## 03B.3C.1
Core holds visual metadata contracts, deny-only inference routing, resource admission estimates and the development diagram evaluator. Rewind owns transient human labels and marker evidence. [Visual privacy and authority](VISUAL_INTELLIGENCE.md) describe the future consent boundary. Ghost and Echo are unchanged.
