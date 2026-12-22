# Research protocol
Hypothesis: under identical permissions the proposed planner preserves more verified work than restart while maintaining recovery success. Report failures and overhead even when the hypothesis fails. No measurements yet.

## Early falsification experiments
| Earliest phase | Experiment and decision rule |
|---|---|
| 1 | Clean install and build on Fedora using locked versions. Test secondary Windows portability when available and record gaps |
| 2 | Attempt out-of-root writes through renamed parents and Windows junctions in a disposable tree. Any external change blocks Echo writes |
| 3 | Compare two plausible file rules on ten unseen synthetic cases. Require clarification on every disagreement. Probe local providers one at a time and disable any that exceed configured memory or timeout |
| 4 | Enumerate all reachable states for small boards with and without a spare slot. Compare costs and measure growth from 4 to 12 pieces. Any oracle mismatch blocks optimality claims |
| 5 | Replay 20 label and layout changes with duplicate controls. Any confident wrong highlight requires stricter abstention |
| 6 | Collect 30 labeled views across three lighting conditions. Require zero false restored states. Improve lighting or marker size before adding learned detection |
| 7 | Terminate at each journal boundary and after item 63. Any duplicate, missing output or modified sentinel blocks automation |

## Paired benchmark
Freeze demonstrations, weights, seeds, hardware, provider versions and time limits before evaluation. Split by workflow family or board arrangement to keep demonstration variants out of held-out trials. Start with 30 seeded disturbed cases and 10 clean controls per domain. Include impossible and ambiguous cases as separate strata. Shuffle strategy order, restore identical snapshots and use the same safety gates, action catalog and independent goal checker.

1. Complete restart resets what can safely be reset and replays the procedure. Count reset costs.
2. Reverse chronological recovery undoes eligible steps back to a valid checkpoint and replays.
3. Fixed procedural recovery follows the first unmet reference step and its suffix.
4. Conventional retry repeats the failed operation up to three times and continues the original queue.
5. Minimum-disruption recovery replans from fresh evidence with recorded weights and search status.

Use scripted replay for paired comparisons. Report live human timing separately with consent. Record per-trial manifests, expected faults, observed discrepancies, strategy, action trace, final facts and refusal reason. Separate infeasible cases from feasible success and report unsafe attempts across both.

## Measures
- Success = independently verified recoveries / feasible trials. Count timeouts as failures. Report elapsed detection-to-verification time and corrective action count including retries, with failed durations separate.
- Preservation = initially correct protected facts never disturbed / initially correct protected facts. Mark empty denominators unavailable. Report final correctness separately.
- Detection accuracy = (TP + TN) / labeled decisions. False positive rate = FP / (FP + TN). Count abstentions separately and report coverage. Score each decision against ground truth before recovery.
- Replanning latency spans new evidence to validated preview. Record median and p95, peak resident memory and CPU time per run.
- Duplicate prevention = replay opportunities with no extra output and exactly one valid result / all replay opportunities. Rollback success = verified restorations / eligible requested inverses.
- Report raw counts, paired differences and 95% bootstrap intervals by scenario. Vary disruption weight including zero and compare exact versus approximate search on overlapping sizes. Report measured performance separately from estimated plan cost.

## Phase 03B.1 evidence
[Aegis Benchmark v1](AEGIS_BENCHMARK.md) establishes a proposal-quality baseline with [predefined scoring](BENCHMARK_METHODOLOGY.md). The [development results](BENCHMARK_BASELINE.md) evaluate text only. The recovery strategy experiments and live verification above remain proposals. Freeze candidate configurations before using validation and protect the final split from selection.

## Phase 03B.2A evidence

[Paired interventions](BENCHMARK_EXPERIMENTS.md) isolated output budgets, then schema guidance, then a bundle of instruction changes. Each condition has one observation per development case. E improved 12 and lost two against A. The next candidate should support local CPU inference, bounded schema generation, exact short decisions, reliable abstention and verified minimum-action proposals. Compare under fixed budgets and include no-op controls. No validation selection or operational approval has occurred.

## Phase 03B.2B evidence

The [development comparison](MODEL_COMPARISON.md) found 24 gains and eight regressions. Structured validity reached 100% while overall accuracy reached 32.22%. The [suitability assessment](LANGUAGE_MODEL_EVALUATION.md) separates abstention from useful discrimination and schema validity from action correctness. Prioritize independent state simulation, trace checking and policy evaluation. No validation or final inference took place.

## Phase 03B.4A

[Experiment G](HYBRID_EVALUATION.md) paired frozen F proposals with two independently scored alternatives. The eligible subset increased from six to fifteen correct boards after verification and replacement. Deterministic planning alone tied hybrid selection. Coverage was only one sixth of development. Preserve the raw model score separately and require new evidence for other domains. [Exhaustive algorithm tests](RECOVERY_ALGORITHMS.md) address exact permutation distance independently of the model.

## Phase 03B.4B · Interactive simulation

The [playground](RECOVERY_PLAYGROUND.md) illustrates the difference between a valid action schema, an authorized simulation and goal satisfaction. It adds no cases to Experiment G. In two authorized six-slot Chrome trials, local qwen2.5:7b returned a valid empty list both times. Provider timings were 4,305.6 and 3,686.2 ms. Core reported two remaining placement differences and selected the verified exchange of positions 2 and 4. The original cost zero and failed the goal. The selected plan cost one.

For 1,000 in-process repetitions with target ABCDEF and observation DACBEF, median and 95th percentile microseconds were 10.58 and 11.85 for compare, 10.01 and 11.26 for plan with comparison supplied, and 95.18 and 135.42 for assess including verification. Measurements used perf_counter_ns, a prebuilt Problem, synthetic operator scope and unset cancellation event. They exclude HTTP, authentication and storage.

One Chrome replan sample took 18.1 ms from Add swap to a frame after the version changed, 26.8 ms for the loopback plan resource and 191 ms from edit to rendered guidance including 140 ms debounce. A second run measured 31.6, 26.8 and 195.2 ms respectively. The resource duration includes API work, database and transport. These overlapping measurements cannot isolate network latency. This is a demonstration measurement with synthetic evidence, without a human usability trial or external outcome verification.
