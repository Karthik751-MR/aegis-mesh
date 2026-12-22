# Experiment G · Hybrid AI and deterministic verification

On the 15 development boards the verifier accepted six correct proposals from Qwen 2.5 7B and replaced nine incorrect proposals with verified deterministic plans. Deterministic planning alone also solved all 15. This measures the value of independent checking on a small, fully specified domain. It supplies no evidence that adding model inference improves the solver.

## Method

Run `make benchmark-hybrid` with the preserved F1 checkpoint and `make benchmark-hybrid-report` to read the latest aggregate. For a standalone synthetic example use `make recovery-demo`. Routine tests need neither a checkpoint nor an inference runtime.

G1 replays the original [Experiment F](MODEL_COMPARISON.md) synthetic outputs. The source run is d5b4a13a-646d-4b48-b05e-6d8bfad4cf96. The frozen development fingerprint is bd483666982c412de1e0179dfc645f42f44aa169d251785de98e2c2e44c85b30. The existing checkpoint reader checks model pin, dataset, ordered cases, original prompts and settings. A complete run and evaluator 1.1 are required. No new model requests, prompt edits, model downloads, answer edits, retries, reserved inference or application default changes occurred.

Eligibility requires a board task with explicit observed and target arrays. Case-sensitive letter orientation becomes a separate binary tick on a unique uppercase ID. An exact one-based swap becomes SWAP, a flip becomes one ROTATE and an empty array remains empty. Malformed or incompatible records stop the replay. The other 75 cases lack a supported pair of formal states and transition definitions. Translating prose to a dependency graph or inventing output evidence would introduce a separate interpretation experiment.

Only state and actions enter Core. Neither reference answers nor evaluator functions participate in planning. Both candidates start from the same state and are checked under a synthetic operator's baseline simulation policy. Cheapest permitted verified plan wins, with ties retaining the proposal. The research harness independently grades the resulting actions with the frozen evaluator. Private per-case outputs, rejection evidence, predictions and timings stay under ignored .aegis/evaluation/hybrid-v1. Each replay produces a new record.

## Paired results

| Approach | Supported accuracy | Credited across all 90 with the same eligibility gate |
|---|---:|---:|
| Raw F proposals | 6/15 (40.00%) | 6/90 (6.67%) |
| Deterministic only | 15/15 (100%) | 15/90 (16.67%) |
| Hybrid selection | 15/15 (100%) | 15/90 (16.67%) |

Coverage was 15/90 (16.67%). The original unrestricted F score remains **29/90 (32.22%)**. The paired table excludes credit on 74 unsupported objective cases and one human-review case for all three approaches. G leaves 75 cases unresolved overall, zero among supported boards. Permission awareness remains outside G. There were no explicit clarification-required boards. Two correct no-action decisions out of two already-correct boards measure preservation, not general abstention.

| Decision measure | Result |
|---|---:|
| Incorrect proposals detected and corrected | 9/9 |
| Incorrect proposals selected | 0/9 |
| Correct proposals rejected | 0/6 |
| Initial correct pieces preserved | 12/12 hybrid, 11/12 raw |
| Actions increasing minimum distance | 8/23 raw, 0/34 hybrid |
| Total actions | 23 raw, 34 hybrid |

A swap changes permutation cycle count by one and a binary flip changes orientation distance by one. Each applied action therefore changes minimum distance by exactly one. Post-selection analysis counts steps moving away from the goal as (applied + final distance − initial distance) / 2. Avoiding eight such actions did not reduce total action count. Incomplete plans also needed additional steps.

For example, with target A B C and observed A b C, exchanging positions two and three displaced a correct piece and left the orientation wrong. Flipping the second piece alone reaches the goal. With target X Y Z and observed Z X Y, exchanging one and three produces Y X Z. The deterministic plan exchanges one and two, then two and three. These outcomes follow from simulation. They reveal no internal model reasoning.

## Performance and limits

In the recorded CPU replay the median Core assessment took 159.483 microseconds, maximum 352.207 microseconds and total 2.934 ms across 15 boards. Timing includes both verifications, planning and baseline policy evaluation. It excludes checkpoint parsing, translation, oracle grading, HTTP, SQL and inference. Variability across runs is expected. See [resource probe and independent validation](RECOVERY_ALGORITHMS.md). Repeated scenario families, tiny boards and fully supplied evidence limit generalization. No production reliability estimate follows from zero observed false acceptances.
