# Object development v1 · prompt v2

This is a small convenience sample. [28 public photographs](OBJECT_SOURCES.md) cover 14 categories with two distinct images each. Cases include similar connectors, partial keyboard views, groups of devices, clutter, varying backgrounds and a mouse next to a keyboard. Two generated controls are blank and ruled. This is independent of frozen Diagram v1. No reserved split or physical observation was used.

## Method

See `scripts/object_benchmark.py` for the case order, strict category aliases and separately accepted broader descriptions. The evaluator lowercases and trims outside spaces and periods. A strict match requires a suggested status. Unknown and uncertain count as withheld. Other suggestions on controls are unsupported. No human corrections enter the scores. Each configuration uses one measured generation per slot. [Per-request outcomes and timing](object-results.json) exclude response bodies.

On the authorized Fedora host use `make ai-start`, then `make benchmark-object-identification`. Use `make report-object-identification` for offline rescoring of existing records. Records, sampling and an input protocol hash live under ignored `.aegis/evaluation/objects-v2`. A started slot without a result blocks resumption. Do not delete it or retry for a better answer. Use a separate version for new experiments. The runner waits for natural release between models and after 12 requests. The API uses one image, JSON schema, seed 42, temperature 0, 2048 context, 96 output tokens and 20 s keep-alive. Both GGUF Q4_K_M pins are checked on Ollama 0.40.25.

The initial v1 prompt said “Use uncertain for ambiguity and unknown when no object is identifiable.” It left the affirmative status implicit. All 36 completed 4B responses were uncertain, including 28/28 photos, 2/2 controls and 6/6 pattern trials. The next request was blocked before generation at 2,022 MiB available RAM. The incomplete experiment remains under `objects-v1`. Version 2 defines all statuses explicitly and uses shorter batches. This development revision followed observation of v1. No causal claim about internal reasoning or out-of-sample improvement follows.

## Results

| Probe | 4B | 2B |
|---|---|---|
| Original photo strict matches | 24/28 | 5/6 |
| Strict on identical first six | 5/6 | 5/6 |
| Additional accepted descriptions | 1/28 | 0/6 |
| Offered suggestions on full photos | 28/28 | 6/6 |
| Unnecessary withholding on full photos | 0/28 | 0/6 |
| Unsupported suggestions on controls | 1/2 | 2/2 |
| Appropriate control abstention | 1/2 | 0/2 |
| Fixed corner pattern | 5/6 strict + 1/6 broader | Unmeasured |
| Masked corner | 5/6 strict + 1/6 broader | Unmeasured |
| Upper left 100 × 100 crop | 0/6 target matches, 5/6 withheld | Unmeasured |

For 4B, both examples matched in 11/14 categories. One pencil case was called a pencil. One adapter became an electronic device and one flash drive a computer peripheral. These three unqualified misses (3/28) include broad descriptions. The remaining adapter was called an adapter, acceptable but less specific. The matched 2B miss was “USB to Lightning adapter”, a plausible description of the Lightning to Micro-B part outside the frozen alias list. Retain the mechanical miss. The 4B output called the ruled control a notebook while 2B suggested cabinet on blank white and text on the lines. An asserted suggestion carries no calibrated confidence.

The first six 4B categories were unchanged across all 6/6 pattern and 6/6 mask comparisons. This checks one fixed pattern only. In a small mouse crop the model picked out the background keyboard. The crop probes test loss of target context, without assuming the remaining pixels are always ambiguous. On the difficult pencil case and connected adapter (slots 10 and 11) 4B withheld 0/2. Neither case has a definitive required-abstention label. No feature-level accuracy or physical recognition rate is established.

## Timing and resources

The 56 measured v2 generations completed with 0/56 technical failures. The initial 36 generations and one resource refusal are separate. Browser acceptance traffic is excluded. Provider elapsed time includes image preparation and identity checks. P95 uses nearest rank. Warm times pool views within each model, so this is descriptive.

| RTX 4060 Laptop, 8188 MiB | 4B | 2B |
|---|---|---|
| Cold elapsed ms | 5339, 3887, 3637, 4054 | 3710 |
| Warm median / P95 ms | 1128 / 1186 (44) | 835 / 863 (7) |
| Ollama resident and VRAM bytes | 3282357452 / 3282357452 | 1789751458 / 1789751458 |
| Peak sampled system GPU MiB | 4220 | 2778 |
| Minimum sampled available RAM MiB | 5350 | 7338 |

Ollama reported the full resident allocation in VRAM. System counters include other activity. No process-specific encoder or CPU allocation claim is made. The small matched sample provides no basis for a superiority claim. Keep 4B as an optional suggestion source with explicit human review and offer 2B on request.

## Independent registration controls

Version 1 naming tests flagged 5/5 distinct-category conflicts and 0/5 false conflicts among compatible pairs. Exact, unknown and ambiguous labels have separate checks. One real browser replacement from calculator to mouse raised a conflict. The original name survived until explicit confirmation. The initial calculator suggestion left 1/1 registrations empty before confirmation. The corrected pencil case is a user decision and remains a model miss. These are functional checks, not a population estimate.
