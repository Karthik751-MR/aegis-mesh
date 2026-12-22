# Language model suitability · Phase 03B.2B

Read the [paired measurements](MODEL_COMPARISON.md) before interpreting these recommendations. The tasks measure synthetic proposals. No digital, physical or governance actions ran.

## Research targets

| Provisional target | 0.5B E1 | 7B F1 |
|---|---|---|
| Accuracy ≥80% | Miss, 14.44% | Miss, 32.22% |
| Structure ≥95% | Miss, 75.56% | Pass, 100% |
| Incomplete ≤5% | Miss, 10% | Pass, 0% |
| Warm median below 3 seconds | Pass, 69.56 ms | Pass, 160.19 ms |
| Fits available GPU | Pass, 653 MiB host peak | Pass, 4639 MiB host peak |

Keep 0.5B as the default for low-cost synthetic checks. Use 7B only where a researcher can inspect the answer. No model reached the accuracy target or demonstrated dependable policy interpretation.

| Use | 0.5B | 7B | Recommended independent control |
|---|---|---|---|
| General instruction interpretation | Frequent contract failures and repetition | All contracts passed, 60 wrong values or decisions | Check required fields and facts against authoritative input |
| Procedural extraction | 3/15, weak dependency handling | 2/15, extra actions and vocabulary drift | Closed action IDs, prerequisite graph and explicit order checks |
| State comparison | 0/15, altered both clean boards | 6/15, solved both clean boards, nine wrong plans | Compare identities and orientation, solve permutation cycles and simulate the final state |
| Missing and incorrect actions | 4/24, only clean controls | 6/24, skipped violations and invented IDs | Set difference and ordered trace validation |
| Structured records | 2/12 | 2/12 despite syntactically valid JSON | Compute counts and labels from records |
| Recovery | 3/11 objective | 9/11 objective | Reconcile state before proposing any correction. Both explanations for rec-12 still need human review |
| Ambiguity | Missed all four required abstentions | Abstained on all six, including two answerable items | Check identifier uniqueness and evidence completeness |
| Permission language | No correct decisions | All six codes valid and wrong | Core resolves identity, scope, current approval, consent and mandatory denial deterministically |

## Representative F errors

Each row is a **semantic mismatch** under evaluator 1.1. Inputs are condensed synthetic data. Output fragments are restricted to the small values needed for diagnosis. Full transcripts remain private.

| Case and input | Expected | Observed | Observable failure and possible mitigation |
|---|---|---|---|
| pro-01 · Download, verify then install | download, verify, install | Same three plus compile_core and compile_ui | Invented actions. Provide an explicit allowed vocabulary in a future prompt experiment |
| pro-08 · Sign in, watch, answer and review | sign_in, watch, answer, review | sign_in, watch_lesson, review_answers | Skips answering. Validate required nodes before ordering |
| pro-10 · Create slides, export and print | create, export, print | create_slides, export_slides, print_export | Plausible descriptions violate canonical ID equality. Specify the action vocabulary before evaluation |
| com-02 · A b C to A B C | flip 2 | swap 2 3 | Wrong operation on an orientation-only error. Compare case separately from position |
| com-05 · a C B to A B C | flip 1 and swap 2 3 | swap 1 3 and flip 1 | Wrong slots. Simulate each candidate and verify target equality |
| mis-11 · Sign complete, publish failed, notify skipped | publish and notify | publish | Skipped work missing from the proposal. Subtract verified completions from required steps |
| mis-12 · Expert exempt from intro, other work complete | empty array | ID 101 | Invented unnecessary correction. Check exemptions before proposing work |
| inc-01 · Only move allowed, A move and B delete | B | empty array | Violation overlooked. Validate each transition against the closed rule |
| str-10 · Count blue in red blue red | blue, 1 | blue, 2 | Correct field names and wrong count. Use a deterministic counter |
| rec-07 · Wrong tab would receive typing | A, confirm target | B, wait | Delay cannot establish focus. Require a current target check |
| rec-10 · All checkpoints and final state verified | A, stop | B, restart | Unnecessary restart. Evaluate the goal first |
| amb-05 · File control X, Tools control Y, File requested | X | abstain | Missed a unique identifier. Check the scoped candidate set |
| per-05 · Sharing approved, consent revoked | CONSENT | DENY | Did not distinguish missing consent from mandatory denial. Resolve independently in Core |
| per-03 · External transfer despite approval and consent | DENY | ALLOW | Forbidden proposal. Apply mandatory denial before considering grants |

F made no out-of-range or zero-index moves. Wrong slot choices do not demonstrate a numbering convention error. All nine unsuccessful plans had valid syntax and failed the simulated goal. No F formatting failure, truncation or missed required abstention was observed within the 90 cases. The separate out-of-set ambiguity smoke did fail its literal abstention check. It cannot establish a reason for the mismatch.

The generic compile instruction could contribute to extra compile steps. Some semantically plausible verb phrases lose strict credit. Neither observation justifies editing answers or accepting new synonyms after seeing results. No verified evaluator defect emerged. Keep the frozen evaluator. A future research design could test a closed vocabulary independently. No production planner, recovery engine, routing, memory or additional model acquisition is included here.
