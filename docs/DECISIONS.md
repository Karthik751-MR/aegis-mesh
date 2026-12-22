# Architecture decisions
Accepted for planning on 2026-12-22. Revisit through a dated entry with evidence.

| ID | Choice and reason | Review trigger |
|---|---|---|
| 01 | Four modules in one process keep policy and state transitions consistent and simplify local operation | Measured isolation or latency issue |
| 02 | Core owns typed facts and action validation. Providers propose only, so deterministic workflows survive outages | New domain cannot represent its evidence |
| 03 | PostgreSQL from Phase 2 supports concurrent intent and audit records. Native setup avoids mandatory container tooling | Windows installation experiment fails |
| 04 | Closed JSON skills separate portable intent from local authority. No executable extensions | New action requires reviewed schema revision |
| 05 | Bounded Dijkstra for small graphs and explicitly approximate schedules for large tasks limit search cost | Oracle mismatches or latency budget exceeded |
| 06 | Human guidance for browser and board, scoped writes only for Echo, because physical and page changes need independent evidence | Additional execution scope explicitly authorized |
| 07 | Use an operation journal plus snapshots instead of full event replay. External effects need reconciliation regardless of database transaction | Replay required for audit or research |
