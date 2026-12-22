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
