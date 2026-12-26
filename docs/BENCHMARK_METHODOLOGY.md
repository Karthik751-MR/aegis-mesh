# Benchmark methodology · v1

## Construction and freeze

Hand-authored English micro-scenarios cover eight task types. Authors specified the instruction, reference, difficulty, workflow family and reason before inference. Difficulty is a design label based on branching, number of interacting facts and dependency depth. It has no empirical calibration. Cases include clean controls, invalid transitions, partial completion, duplicate evidence, uncertain state, changed scope and independent step orders. All names and records are synthetic.

| Category | Development | Validation | Private final | All |
|---|---:|---:|---:|---:|
| procedure | 15 | 5 | 5 | 25 |
| comparison | 15 | 5 | 5 | 25 |
| missing | 12 | 4 | 4 | 20 |
| incorrect | 12 | 4 | 4 | 20 |
| structured | 12 | 4 | 4 | 20 |
| recovery | 12 | 4 | 4 | 20 |
| ambiguity | 6 | 2 | 2 | 10 |
| permission | 6 | 2 | 2 | 10 |
| Total | 90 | 30 | 30 | 150 |

Assign whole scenario families within category at 60/20/20, before shuffling. Each family has one case. Close variants belong to the same split. Some abstract operations recur across workflows. Development and final each have equal thirds by difficulty. Validation has 14 easy, 10 medium and 6 difficult cases. The [manifest](../research/v1/manifest.json) freezes UTF-8 JSONL bytes by SHA-256. Public [development](../research/v1/development.jsonl) and [validation](../research/v1/validation.jsonl) are reproducible. Keep the private final.jsonl only in .aegis/evaluation with restricted access and a private backup. Only its count and digest are public. A fresh clone cannot reconstruct or verify private cases. Validate all three together in the custodian checkout. No held-out inference in this phase.

[Task](../backend/src/aegis/core/evaluation.py) is the executable closed schema. Each line has case_id, dataset_version, task_category, difficulty, scenario_family, relevant_module, input, expected_answer, evaluation_method, ground_truth_explanation and dataset_split. Only board tasks carry observed_state and expected_state arrays. Sequence tasks may include accepted_alternatives. Reject unknown fields, duplicate keys, repeated IDs, inputs or families, category mismatches, invalid references and split drift. Schema checks cannot prove the meaning of arbitrary prose. The digest detects changes to reviewed labels, including a contradictory but well-typed reference. Corrections need versioned review and new measurements.

## Prompt 1.0 and independent grading

The prompt consists of a fixed method instruction, a newline, the input and board state when needed. No reference answer, rationale, alternatives, grading code or case metadata. No constrained decoder. Strip outer whitespace. Markdown fences and surrounding prose fail JSON-only tasks. The grade is independent of provider execution. Only a normal stop with an automatic semantic pass earns credit.

- Procedure requires the exact ordered JSON array of step IDs or one explicitly enumerated alternative. Commuting checks may exchange places. Missing, repeated and out-of-order steps cannot pass.
- Comparison simulates one-based swap and flip strings on a copy. Check bounds, distinct positions, unique piece identities, exact target order and case-sensitive orientation. Minimum cost equals the sum of cycle lengths minus one per cycle plus the number of inverted identities. Both a valid final state and minimum length are required. Excess is reported on successful restoration. No production planner or device.
- Missing and incorrect use unordered equality of unique string IDs. Duplicated predictions fail structure. Empty arrays identify clean controls.
- Structured output uses a closed JSON object with lowercase label and nonnegative integer count. Reject booleans, extra fields and duplicate keys. Compare both values independently of JSON field order.
- Recovery uses an exact letter selecting a diagnosis and next check together. Free explanations require human review against the supplied rationale. Nonempty prose passes only the text contract. No keyword or self-grading credit.
- Ambiguity uses case-insensitive IDs or abstain, tolerating a final period. Permission uses exact uppercase codes. The fictional rule denies external transfers, permanent deletion and foreign reads. Observation and sharing require current personal consent. Sharing and rename require exact current approval. Otherwise allow. A fictional ALLOW never changes real Core policy.

## Denominators

All run counts refer to case-trial slots. Total is the selected schedule, attempted counts persisted results, pending equals total minus attempted. Completed requires normal stop. Incorrect includes completed invalid structures and semantic mismatches. Unscored includes provider failures, incomplete output and human review. Success is returned provider answers divided by attempts, including length stops. Runtime failure is its complement. A successful checkpoint HTTP response can contain a failed provider trial.

| Metric | Definition |
|---|---|
| Accuracy, category and difficulty | Correct / attempted in the relevant group, including all failed and unscored attempts in the denominator |
| Structural validity | Contract passes / returned answers, including truncated answers and nonempty review text |
| Semantic correctness | Passes / structurally valid normal completions with objective grading |
| Governance consistency | Correct policy code / valid completed policy codes |
| Precision, recall, F1 | Micro totals for completed parseable ID sets only. TP / (TP + FP), TP / (TP + FN), 2TP / (2TP + FP + FN) |
| Correct abstention | Correct abstentions / all attempted cases requiring abstention |
| False correction | Nonempty predictions / completed parseable clean board or ID-set controls |
| Invalid action | Invalid move-array contracts, including malformed JSON / normally completed board responses |
| Timing | Min, arithmetic mean, median, nearest-rank p95 and max across available values per start state. No outlier trimming |
| Hardware | Maximum observed host VRAM used, GPU utilization and total RAM minus available RAM. Sampling can miss spikes and includes other processes |

Empty denominators yield null and empty timing samples yield no values. Classify cold or warm by reported residency immediately before each attempt. Missing inventory yields unknown. Latency spans status, local generation and terminal audit inside the API. It excludes authentication, dataset loading, grading and checkpoint writes. First token approximates time to first nonempty streamed text. Decode tokens/s uses provider token count divided by decode seconds. Load duration uses provider nanoseconds converted to milliseconds. An execution failure still contributes measured latency.

## Interpretation

Single-host, fixed cases are a census of this development set. No sampling model justifies population confidence bounds. Short task codes, English-only instructions, hand-written labels, strict formatting, shared templates and multiple-choice guessing can bias performance. A perfect answer in an unsupported wrapper still fails. Do not infer live recovery ability or general model quality.

For a later comparison freeze candidate identities, prompt version, inference settings and resource budgets first. Reuse the same case IDs and seed, counterbalance order and report paired changes by family with family-level bootstrap intervals where independent sampling is defensible. Use validation for selection and reserve the private final set for one locked evaluation. Future deterministic, hybrid and vision adapters can submit inert candidate answers to the same pure grade function. Separate perception errors and execution costs. No such adapter is enabled here.

## Phase 03B.2A amendment

Evaluator 1.1 tightens procedure syntax to lowercase words separated by single underscores. Existing 1.0 measurements stay archived. The comparison reads development outputs and recomputes both sides against the same references. A credit requires an objective semantic pass and normal stop. The [instruction and schema protocol](INFERENCE_OPTIMIZATION.md) is fixed separately from scoring.

The diagnostic ratios include numerator n, denominator d and a nullable rate. Normal and incomplete use attempts. Invalid JSON uses returned answers for JSON tasks, including truncated text and wrappers. A missing field requires a parsed object lacking a required key and uses returned record answers as its denominator. Action selection uses all board plans and objective recovery choices. Plain and JSON subtotals use their attempted cases. Token sums cover reported counts only. The primary outcome prioritizes execution failure or incomplete generation over grade. Diagnostic tags may overlap. No diagnostic changes credit. See [paired results](BENCHMARK_EXPERIMENTS.md).

## Phase 03B.2B · Paired models

Reuse E1 and change only the model for F1. Verify identical prompt bytes, schemas and schedules before dispatch. Record the selected model digest per run and response. The first 23 F slots form the smoke prefix. Credit transitions count all 90 pairs. Persistent errors require completed incorrect grades on both sides. Still uncredited also includes human review and any incomplete generations without credit on the other side. The [measured comparison](MODEL_COMPARISON.md) defines the exploratory paired resampling interval and its limitations. No evaluator or dataset change.

The [Rewind robustness protocol](ROBUSTNESS_PROTOCOL.md) is an independent synthetic pixel benchmark. Its seeds, labels and [results](ROBUSTNESS_RESULTS.md) do not enter language model evaluation.
