# Phase 03A measurements

Measured on Fedora Linux 45, 2026-12-22. These are local observations on synthetic tasks. They establish a working inference path and illustrate the limits of the small model. They cannot establish general accuracy, production capacity or reliable recovery reasoning.

## Reproduce

Follow [the runtime guide](AI_RUNTIME.md). Use the host terminal, rootless Podman with the PostgreSQL 17 image, GPU access if available, and a quiet machine. Start the project service and check `make ai-status`. For a model-cold run wait until loaded is false. Run `make ai-benchmark` once. It prints fixed synthetic results, timing and host samples to the terminal. For a single factual request use `make ai-smoke`. The two commands create isolated PostgreSQL clusters and ephemeral test administrators. They use the real authentication, policy, audit, HTTP adapter and model. The harness never enrolls users in development.

The five prompts and JSON schema live in [inference.py](../backend/src/aegis/core/inference.py). [benchmark.py](../scripts/benchmark.py) repeats the ordered list twice in a single process. One request at a time, temperature 0, seed 42, context 2048, maximum 96 output tokens, keep-alive 60 seconds. No automatic retries. The model was initially unloaded. Existing filesystem and NVIDIA caches were retained. Nine subsequent requests were warm. A fresh host can take substantially longer.

## Measurements

Intel Core i7-12700H, 20 logical CPUs, 15.23 GiB RAM. NVIDIA GeForce RTX 4060 Laptop GPU, 8188 MiB, driver 620.85.02. Ollama 0.40.25, qwen2.5:0.5b, 494.03M parameters, Q4_K_M, manifest a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67.

| Trial | Task | Input / output tokens | Load ms | First text ms | Decode ms | Adapter ms | API ms | Tokens/s | Task check |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 cold | Fact | 44 / 3 | 2071.63 | 2190.80 | 27.68 | 2219.60 | 2244.04 | 108.37 | Pass |
| 2 | Steps | 55 / 16 | 1.02 | 16.07 | 40.96 | 58.22 | 70.04 | 390.64 | Fail |
| 3 | Compare | 60 / 96 | 0.85 | 13.08 | 275.56 | 289.65 | 311.53 | 348.39 | Fail |
| 4 | JSON | 62 / 19 | 1.33 | 27.56 | 53.27 | 81.60 | 93.48 | 356.67 | Fail |
| 5 | Error | 46 / 96 | 1.05 | 3087.58 | 275.19 | 3363.64 | 3385.50 | 348.85 | Fail |
| 6 | Fact | 44 / 3 | 0.70 | 10.70 | 6.50 | 18.20 | 28.51 | 461.54 | Pass |
| 7 | Steps | 55 / 16 | 0.97 | 12.74 | 40.03 | 53.71 | 66.13 | 399.72 | Fail |
| 8 | Compare | 60 / 96 | 0.93 | 8.29 | 262.35 | 272.12 | 294.70 | 365.92 | Fail |
| 9 | JSON | 62 / 19 | 0.83 | 19.54 | 47.83 | 68.57 | 80.39 | 397.23 | Fail |
| 10 | Error | 46 / 96 | 1.09 | 9.82 | 251.76 | 263.18 | 279.99 | 381.31 | Pass |

Median warm API latency was **93.48 ms** (range 28.51–3385.50 ms), median first text 13.08 ms and median generation throughput 381.31 tokens/s. The long fifth trial is included. First text measures wall time to the first nonempty streamed text chunk, an approximation for time to first token. Adapter time includes the local tag check. API time also includes the in-process TestClient, authentication, governance, audit and serialization. Throughput divides Ollama eval_count by eval_duration in seconds. It excludes prompt processing and load time. The [generation API](https://docs.ollama.com/api/generate) reports nanoseconds.

All ten API calls completed. Request failure rate was 0/10. Four completions hit the output ceiling. The fixed task checks passed 3/10. Both factual answers were Mars. Both step responses retained order but missed the comma-separated format. Neither comparison reliably identified the B/C swap. Both JSON outputs passed schema validation and returned A,C instead of B,C. One error explanation met the cause and path-check keyword test despite truncation. Keyword checks can miss valid paraphrases and accept incomplete explanations. No output was used to select or execute a recovery action.

Across 90 host samples VRAM used rose from 102 to 650 MiB, free fell from 7756 to 7208 MiB, GPU utilization ranged from 0 to 90% and CPU activity ranged from 1.01 to 21.65%. Available RAM began at 5933 MiB and ranged from 5469 to 6256 MiB. These system-wide snapshots include unrelated work and can miss peaks. The sampler reads Linux counters over 50 ms and then queries NVIDIA. It does not measure exclusive process RSS.

After the run Ollama reported 454547209 bytes resident out of 454547209 loaded. The smoke check also showed 100% GPU in ollama ps, runner llamacpp and context 2048. Combined with generation and utilization this supports GPU inference. No separate CUDA application or forced CPU benchmark ran. The idle model disappeared from /api/ps after the keep-alive window.

## Initial setup observations

The first ever smoke attempt timed out at 45 seconds with a 504. The model became GPU-resident. A separate warm smoke returned Mars in 10078.55 ms including 10045.71 ms to first text. The precise source of the initial delays was not isolated. The default request deadline was raised to 90 seconds before the ten trials above. Initial smoke attempts are separate from the benchmark sample.

A separate final model-cold smoke check after stopping and restarting the managed runtime returned Mars in 2393.30 ms API time, including 2205.89 ms load and 2342.61 ms to first text. Ollama reported 44 input and 3 output tokens. The inventory subsequently showed unloaded. This confirmation is outside the ten-trial sample.

## Phase 03B.1
The original ten-trial benchmark remains reproducible. The [new development baseline](BENCHMARK_BASELINE.md) uses the [frozen v1 protocol](BENCHMARK_METHODOLOGY.md) with independent grades. Comparing the two percentages as a change in model performance would confound the tasks and scoring rules.

## Phase 03B.2A

[Five configurations on the same 90 development cases](BENCHMARK_EXPERIMENTS.md) show unchanged 3/90 accuracy with plain decoding at 96, 256 and 512 tokens. At 512, schemas yielded 6/90 and revised instructions with schemas yielded 13/90. See the [failure audit](BENCHMARK_FAILURE_ANALYSIS.md) before interpreting the larger structural gains.

## Phase 03B.2B

[Experiment F](MODEL_COMPARISON.md) ran 90 real development requests on the installed Qwen 2.5 7B. The archived E result was 13/90. F earned 29/90 with a 160.19 ms warm median, 59.08 median decode tokens/s across all starts and 4639 MiB observed peak host VRAM. Two separate synthetic probes tested uncertainty and restart recovery. All six fictional permission decisions were incorrect. See [suitability limits](LANGUAGE_MODEL_EVALUATION.md).
