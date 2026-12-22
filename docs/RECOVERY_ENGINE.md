# Shared recovery model

## Implemented subset in Phase 03B.4A

Core now compares [typed synthetic milestones](STATE_REPRESENTATION.md), [replays proposals](SEMANTIC_VERIFICATION.md) and [plans bounded corrections](RECOVERY_ALGORITHMS.md). Current defaults use unit action cost, a 4,096-state BFS ceiling and 200 ms search budget. The broader lifecycle, cost example and external effects below remain future design.

## Future Phase 4 design
Design contract for Phase 4. A task contains ID, skill revision, environment, initial snapshot I, expected predicates E at the current milestone, latest observation O, goal predicates G, invariant constraints, policy revision, checkpoints and ordered history. E follows confirmed dependencies and may admit several legal next steps. G is the final outcome. Never reset I during replanning.

A snapshot is a revision, timestamp and map from (object ID, attribute) to typed value, source, confidence in [0,1] and evidence ID. Missing evidence means unknown. Explicit confirmed absence is a value. Confidence is a source-specific score until calibrated. Reject stale or contradictory evidence and request a new observation before acting on affected facts.

An action has ID, kind, bound targets, prerequisite predicates, required prior steps, predicted effects, invariant checks, permission, approval mode, estimated seconds, risk, inverse or irreversible flag and verification predicates. Only trusted adapter definitions supply effects. A plan records ordered actions, snapshot revision, cost breakdown, search status and approval digest. History records attempted, observed and verified outcomes separately.

## Decision procedure
1. Compare known O with E and G. Split satisfied, contradicted and unknown facts. If G is freshly verified, finish even if demonstration order differs. Rank possible causes from the last confirmed transition, unmet prerequisites and intervening events. Present alternatives as hypotheses.
2. Compile adapter alternatives and optional model suggestions into allowlisted transitions. Reject cycles in prerequisite graphs, unavailable capabilities, forbidden scope, unsafe effects and unsupported irreversible actions. Explicitly mark pending approvals. Simulate preconditions and invariants at every edge. A proposal cannot authorize itself.
3. For small finite graphs run Dijkstra with nonnegative costs, canonical state keys including completed prerequisites and best-known costs. Stop when a goal is removed at minimum cost. Break ties by fewer actions then stable IDs. This proves optimality only within the represented graph and configured costs. Use BFS as a unit-cost oracle. Use A* only with a proven lower bound.
4. Initially cap search at 10,000 expansions or 500 ms, configurable and subject to measurement. On exhaustion distinguish proven unreachable from budget exceeded. For large independent batches use dependency order with verified steps removed. For board cycles move one piece to an empty buffer, free destinations, then return it. Revalidate every heuristic plan by simulation. Report approximate or blocked if no valid candidate exists.
5. Preview, obtain necessary approval, recheck grants and revision, then guide or execute one step. Verify against new evidence and checkpoint. On change outside predicted effects invalidate remaining approval and replan. After three consecutive unsuccessful replans pause for review.

## Cost policy
For each edge use A = 1, T = min(estimated seconds / 60, 1), D = count of previously correct protected facts made incorrect by this edge, R = reviewed risk score from 0 to 1. Freeze the protected set to satisfied milestone and goal facts at planning start. Repeated disturbance counts again. Sum per-edge terms across P.

**C(P) = w1 A + w2 T + w3 D + w4 R**

Start with weights (1, 1, 5, 3). Store finite nonnegative values per run with w1 positive. Use fixed-point units for comparisons. Unknown risk blocks automation. Risk is a penalty, never permission. Example with zero risk and 30 seconds total per alternative, two moves disturbing one correct fact cost 7.5 while three preserving all cost 3.5. These are illustrative inputs.

## Recovery sequence
```mermaid
sequenceDiagram
  participant H as Human
  participant C as Core
  participant D as Domain adapter
  participant J as Journal
  D->>C: Observed facts and revision
  C->>H: Difference, evidence and permitted plan
  H->>C: Confirm scoped plan
  loop Until verified or paused
    C->>C: Check policy and current revision
    C->>J: Record intent
    C->>D: Guide or apply one authorized step
    D->>C: Fresh evidence
    alt Expected effect confirmed
      C->>J: Record verified checkpoint
    else Unexpected change
      C->>H: Pause and preview revised plan
    end
  end
```
