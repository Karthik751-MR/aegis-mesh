# Semantic verification

Core verifies a proposal as inert data. The [state contract](STATE_REPRESENTATION.md) describes the only inputs. A successful prediction proves a property of the supplied simulation. It grants no authority and proves no external change.

```mermaid
flowchart TD
  S[Closed state and proposal schemas] --> D[Compare evidence with target]
  D --> A[Replay proposal on copy]
  D --> B[Generate bounded candidate]
  B --> C[Replay candidate on separate copy]
  A --> E[Check final predicates and disruption]
  C --> E
  E --> P[Evaluate policy per candidate]
  P --> R{Any valid permitted plan?}
  R -->|Yes| G[Return lower known cost and both traces]
  R -->|No| X[Abstain with evidence]
```

Structural errors fail at ingress with redacted HTTP 422. The action discriminator and typed arguments reject unknown operations and client-supplied effects. The verifier applies each transition in order. On failure it retains the last valid prediction, applied count and failing reason. A valid prefix cannot hide an invalid suffix. The empty plan represents no action. A null recommendation means no selection.

| Simulated action | Preconditions and postcondition | Simulated reversal |
|---|---|---|
| SWAP a b | Distinct in-range unlocked slots on a permitted edge, vacancy allowed only when enabled. Exchange contents including orientation | Same exchange |
| ROTATE slot delta | Occupied unlocked slot. Add +1 or −1 modulo turns | Opposite turn |
| INSERT_REQUIRED_STEP id at | Missing required step, dependencies satisfied before the one-based destination. Insert in future sequence | Restore previous schedule |
| REORDER_STEP id at | Unique future step, different destination, prerequisites earlier. Remove then insert using final index | Restore previous schedule |
| VERIFY_OUTPUT id | Complete and matching evidence without checkpoint. Predict checkpoint | Restore previous record |
| RESUME_OPERATION id | Reversible pending operation with confirmed absent output and no checkpoint. Predict completion, matching output and checkpoint | Restore previous record |

Schedule edits cannot introduce a new violation for another previously satisfied step. Unresolved conflicts, missing evidence, partial or failed operations require clarification or reconciliation. Unknown transitions fail closed. Each successful effect reports affected IDs, simulated inverse, unit cost, remaining difference count and simulation permission. There is no general undo operation.

Discrepancies identify predicate, entity and location, with evidence tied to snapshot ID and version. A supported correction describes a local capability. Locks, other discrepancies, budget or policy can still block the plan. No causal diagnosis is inferred. The original and candidate checks carry semantic status and a separate governance verdict. Changed IDs count distinct directly edited entities. Disturbed IDs count initially satisfied entities that lose satisfaction at any point. Loop erasure counts repeated states and redundant actions. A known cheaper verified plan can establish further excess actions. This is a lower bound, especially for failed plans.

Verification reports VERIFIED or NO_ACTION_REQUIRED on success. PRECONDITION_FAILED, CONSTRAINT_VIOLATION, UNSUPPORTED, INSUFFICIENT_INFORMATION and GOAL_NOT_REACHED distinguish failures. A cheaper permitted alternative marks VALID_BUT_SUBOPTIMAL. GOVERNANCE_DENIED, APPROVAL_REQUIRED or CONSENT_REQUIRED withhold that candidate independently. An allowed simulation never overrides missing adapter permissions. Ties preserve the verified original. Search status refers to the independently generated candidate, even when a proposal is selected. Cancellation withholds recommendations.

The [experiment](HYBRID_EVALUATION.md) identifies the original as an AI proposal. The API labels a verified caller proposal without assuming its authorship. Future work needs independent outcome observations before any external success claim.
