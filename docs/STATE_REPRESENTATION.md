# State representation in Core

A synthetic milestone is a frozen value S = (task_id, kind, state_id, version, confidence, evidence, expected, observed, constraints). Core accepts closed Pydantic objects in [state.py](../backend/src/aegis/core/recovery/state.py). Identifiers are case-sensitive ASCII symbols starting with a letter, followed by up to 31 letters, digits, underscores or hyphens. They never resolve to files, skills, accounts, capabilities or devices.

The positive version identifies the source observation. A prediction keeps that version for provenance. Only a fresh observation can supply a new version. Snapshot equality includes all fields, including provenance. Goal satisfaction instead requires sufficient evidence and zero differences. Simulations copy immutable tuple fields without mutating the input. JSON arrays represent tuples. For canonical storage, serialize validated values with sorted object keys and preserve tuple order. Locks, edges and prerequisite IDs are sorted sets. Steps and operations in the goal are keyed by ID. Operation evidence is sorted by ID, status, output and checkpoint, keeping duplicates as conflicts. Position and procedure order remain significant.

Evidence defaults to known with confidence 1 for the synthetic fixtures. Unknown, ambiguous, conflicting or confidence below 1 blocks inference of errors from that snapshot. This conservative gate makes no claim about calibration. Future adapters must explicitly supply uncertainty and bind evidence to a fresh owned revision.

## Three projections

| Kind | Expected | Observed | Meaning of completion |
|---|---|---|---|
| board | 1–32 slots, unique pieces, at most one explicit vacancy | Same length, known pieces, absences or unknowns | Every identity in its target slot at target orientation |
| procedure | 1–32 unique step definitions, required edges and optional flags | Immutable completed prefix and editable future sequence, at most 32 combined | Each required step once with prerequisites earlier, any valid linear extension |
| workflow | 1–32 independent operation IDs with reversibility flags | Up to 32 status, output and checkpoint records | One complete record per ID with matching output and verified checkpoint |

Board positions are one-based. A null slot is confirmed empty. A piece with null ID is unobserved. Unknown identities suppress missing-identity conclusions. A null orientation blocks completion. Omitted orientation means tick zero. There are 2–4 cyclic ticks. Locked slots forbid swaps and turns. An absent edge list permits all pairs, while an empty list permits none. Explicit edges require ordered endpoints on at most eight slots.

A step has id, requires and optional. An optional step becomes required when a selected or mandatory step depends on it. Cycles and undefined prerequisites are invalid. Extra and duplicate steps require review. The procedure models schedule edits only. A valid future schedule cannot establish that any operation ran.

An operation is irreversible by default. A missing record is unknown. Pending, partial, failed and complete describe reported status. Output evidence is absent, match, conflict or unknown. A completion marker alone is insufficient. Even a consistent synthetic record establishes only the represented predicates.

## Integration boundary

The three projections correspond to the skill environments rewind_board, ghost_demo and echo_workspace. Their identifiers can carry validated symbolic skill targets and prerequisites. Current routes neither load a skill nor compile imported steps. Future Rewind observations must distinguish occlusion from absence. Ghost must separate confirmed history from future steps. Echo must reconcile independent output evidence with the journal. Each adapter will require its own scope, live permissions, freshness checks and post-action observation.

## Rewind measurements v1

[Spatial snapshots](MARKER_VISION.md) are session-local observations with continuous positions, time, source frame, coordinate mode and per-identity quality. References are versioned separately. A difference or exchange is descriptive only. Do not pass these coordinates directly to the discrete board planner. Any future conversion requires explicit calibration, validated occupancy and uncertainty handling in Core.
