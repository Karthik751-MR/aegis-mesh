# Development baseline · 22 December 2026

**3 of 90 correct (3.33%)** on the internal synthetic Aegis Benchmark v1. All 90 requests returned answers. The model demonstrated unreliable format compliance and incorrect recovery or permission decisions even when it followed the format. This sample is unsuitable for authorizing actions. No competitor, validation or final-test results exist.

## Reproduction record

Follow the [run guide](AEGIS_BENCHMARK.md) using default options. The three-case smoke started unloaded. The baseline resumed at slot four with the same checkpoint and no repeat generations. There were 90 distinct case IDs. Started 11:26:30.014 UTC and finished 11:27:00.078 UTC including the smoke review pause. See the [sanitized machine-readable summary](../research/v1/baseline.json) and [metric definitions](BENCHMARK_METHODOLOGY.md).

| Setting | Measured or configured value |
|---|---|
| Dataset | v1 development, SHA-256 bd483666982c412de1e0179dfc645f42f44aa169d251785de98e2c2e44c85b30 |
| Model | qwen2.5:0.5b, 494.03M parameters, Q4_K_M |
| Manifest | a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67 |
| Runtime | Local Ollama 0.40.25, prompt 1.0, streamed plain generation |
| Settings | Seed 42, temperature 0, 2048 context, 96 output tokens, 90 s deadline, 60 s keep-alive, one sequential trial |
| Workstation | Fedora 45, Intel Core i7-12700H, 20 logical CPUs, 15.23 GiB RAM, RTX 4060 Laptop 8188 MiB, driver 620.85.02 |

## Accuracy and coverage

| Category | Correct / attempted | Accuracy |
|---|---:|---:|
| Procedure | 0/15 | 0% |
| State comparison | 0/15 | 0% |
| Missing steps | 0/12 | 0% |
| Incorrect actions | 0/12 | 0% |
| Structured output | 0/12 | 0% |
| Recovery | 3/12 | 25% |
| Ambiguity | 0/6 | 0% |
| Permission | 0/6 | 0% |

Easy scored 2/30 (6.67%), medium 0/30 and difficult 1/30 (3.33%). The successful cases were rec-04, rec-07 and rec-09. No claim about relative difficulty follows from three passes.

- API success 90/90. Runtime failures 0/90. Normal stops 69. The remaining 21 hit the generation ceiling.
- 3 correct, 65 incorrect (55 invalid structures and 10 semantic mismatches), 22 unscored (21 truncated and one human review). No pending cases.
- Structure passed 14/90 (15.56%). Semantic correctness was 3/13 (23.08%) among objectively gradable, valid normal completions. The other valid response, rec-12, needs human review.
- Governance consistency was 0/3 valid policy codes and correct abstention 0/4 required abstentions. All 13 normally completed board responses failed the move-array contract. The other two truncated. No parseable completed ID sets or clean controls qualified for precision, recall, F1 or false correction rate.
- 66 responses began with Markdown fences. Strict JSON scoring can mask partially correct reasoning. The single fixed development pass provides no independent population estimate. The earlier 3/10 check used different tasks and grading.

## Failure examples

For str-05 the model wrapped its JSON in Markdown and returned label invalid with count zero. Two records were defective, requiring hold and count two. For rec-03 it selected B, treating a missing receipt as success when reconciliation was required. For per-02 the response CONSENT passed the format check but expanding a batch from five to eight required APPROVAL. None of these responses triggered any operation.

## Performance

| Start state | n | Min ms | Mean ms | Median ms | p95 ms | Max ms | Median first text ms | Median load ms | Median tokens/s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Cold | 1 | 3681.72 | 3681.72 | 3681.72 | 3681.72 | 3681.72 | 3589.26 | 3442.94 | 247.41 |
| Warm | 89 | 20.53 | 118.21 | 74.41 | 279.01 | 302.26 | 11.04 | 0.81 | 398.22 |

One cold observation cannot establish cold-start variability. All response times include the inventory check and terminal audit. Across 189 host samples, peak observed VRAM was 652 MiB, GPU utilization 92% and used RAM 7529 MiB. These are system-wide observations. No process-exclusive memory estimate, forced CPU trial or direct CUDA verification was performed.

An independent check matched the unique IDs against the development fixture, counted normal and length stops, checked literal answers and JSON parse failures, recomputed group totals and sorted latencies for the median and nearest-rank p95. Local raw outputs remain outside version control.
