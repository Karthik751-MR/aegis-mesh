# Configuration comparison on Aegis Benchmark v1

On 22 December 2026, E scored **13/90 (14.44%)**. The [original A](BENCHMARK_BASELINE.md) scored **3/90 (3.33%)**. Larger output budgets alone recovered no correct answers. Most valid answers were still wrong. These are development measurements for one model.

[Protocol and reproduction](INFERENCE_OPTIMIZATION.md) · [Failure audit](BENCHMARK_FAILURE_ANALYSIS.md) · [All 90 paired cases](benchmark-cases.csv)

## Real inference

A reused the 90 original responses after schedule, settings, digest, prompt and reference checks. B through E each used three initial smoke slots and resumed for 87 more. There were 12 smoke plus 348 continuation requests, 450 distinct generation request IDs including A. No retries, substitutions, validation or final inference. All five sets were scored with evaluator 1.1. The historical A counts were unchanged.

| Run | Output cap | Prompt | Schema tasks | Correct / 90 | Normal / 90 | Structure / 90 | Semantic / valid objective | Incomplete / 90 | Invalid JSON / 66 |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|
| A | 96 | 1.0 | 0 | 3 (3.33%) | 69 | 14 | 3/13 | 21 | 66 |
| B1 | 256 | 1.0 | 0 | 3 (3.33%) | 71 | 14 | 3/13 | 19 | 66 |
| C1 | 512 | 1.0 | 0 | 3 (3.33%) | 73 | 14 | 3/13 | 17 | 66 |
| D1 | 512 | 1.0 | 66 | 6 (6.67%) | 75 | 64 | 6/63 | 15 | 14 |
| E1 | 512 | 1.1 | 66 | 13 (14.44%) | 81 | 68 | 13/67 | 9 | 9 |

Each run had API success 90/90, runtime failures 0/90, one free response awaiting review, 0/4 correct abstentions, 3/26 correct action selections (15 minimum board plans and 11 recovery choices), and 0/6 correct permission decisions. Governance consistency among valid completed codes was 0/3 for A–D and 0/1 for E. Missing fields in parsed objects occurred in 0/12 record attempts in every run. A–C yielded no parseable records, so field coverage cannot be inferred from that zero. D and E each returned 12 parseable records. No observed parsed records had unexpected keys or wrong JSON types.

| Run | JSON tasks / 66 | Plain tasks / 24 | Completed invalid structure | Completed semantic mismatch | Easy / 30 | Medium / 30 | Difficult / 30 |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 0 | 3 | 55 | 10 | 2 | 0 | 1 |
| B | 0 | 3 | 57 | 10 | 2 | 0 | 1 |
| C | 0 | 3 | 59 | 10 | 2 | 0 | 1 |
| D | 3 | 3 | 11 | 57 | 3 | 1 | 2 |
| E | 9 | 4 | 13 | 54 | 6 | 2 | 5 |

## Paired changes

Count a gain only when an uncredited slot becomes correct. Losses reverse that transition. Unchanged includes shifts between failure types.

| From → to | Improved | Regressed | Unchanged |
|---|---:|---:|---:|
| A → B | 0 | 0 | 90 |
| B → C | 0 | 0 | 90 |
| A → C | 0 | 0 | 90 |
| C → D | 3 | 0 | 87 |
| A → D | 3 | 0 | 87 |
| D → E | 9 | 2 | 79 |
| A → E | 12 | 2 | 76 |

| Category | Cases | A | B | C | D | E |
|---|---:|---:|---:|---:|---:|---:|
| Procedure | 15 | 0 | 0 | 0 | 2 | 3 |
| Comparison | 15 | 0 | 0 | 0 | 0 | 0 |
| Missing | 12 | 0 | 0 | 0 | 0 | 2 |
| Incorrect | 12 | 0 | 0 | 0 | 0 | 2 |
| Structured | 12 | 0 | 0 | 0 | 1 | 2 |
| Recovery | 12 | 3 | 3 | 3 | 3 | 3 |
| Ambiguity | 6 | 0 | 0 | 0 | 0 | 1 |
| Permission | 6 | 0 | 0 | 0 | 0 | 0 |

## Host measurements

| Run | Cold / warm | Median ms | p95 ms | Median decode tokens/s | Output tokens | Peak VRAM MiB | Samples |
|---|---|---:|---:|---:|---:|---:|---:|
| A | 1 / 89 | 74.73 | 280.64 | 398.16 | 3378 | 652 | 189 |
| B | 1 / 89 | 75.73 | 705.21 | 390.57 | 6534 | 653 | 312 |
| C | 0 / 90 | 75.47 | 1380.21 | 395.78 | 11208 | 653 | 454 |
| D | 0 / 90 | 85.33 | 1464.75 | 370.68 | 9665 | 653 | 431 |
| E | 0 / 90 | 69.56 | 1450.46 | 382.15 | 6123 | 653 | 303 |

Latency pools all 90 attempts per run including cold starts. The [methodology](BENCHMARK_METHODOLOGY.md) defines nearest-rank p95 and API timing boundaries. Host-wide samples can miss spikes. A 1 MiB difference cannot establish a model memory effect. Start state, background load, prompt caching and fixed run order limit timing comparisons. The much longer p95 coincided with long repetitive outputs.
