# Phase 03B.2A inference protocol

Read the [measurements](BENCHMARK_EXPERIMENTS.md) and [failure audit](BENCHMARK_FAILURE_ANALYSIS.md) together. The model proposes inert synthetic text. Core checks the result independently.

## Controlled variables

The host ran Fedora 45, Python 3.12.14, i7-12700H, 15.23 GiB RAM, RTX 4060 Laptop with 8188 MiB VRAM and driver 620.85.02. The ordinary sandbox could not see the device. Approved host diagnostics reported 7755 MiB free before generation. Ollama 0.40.25 used the existing qwen2.5:0.5b Q4_K_M, 494.03M parameters, digest a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67. No new models or packages. No recording devices.

All configurations used v1 development SHA-256 bd483666982c412de1e0179dfc645f42f44aa169d251785de98e2c2e44c85b30. Same shuffled schedule and generation seed 42, temperature 0, sequential streaming, one attempt, context 2048, keep-alive 60 seconds and 90 second deadline. Other sampling settings used the same runtime defaults. Fixed seeds do not guarantee identical prefixes.

| Configuration | Only change from preceding row |
|---|---|
| A | Original plain 96-token run from 863909e |
| B1 | num_predict 256 |
| C1 | num_predict 512 |
| D1 | Add the Ollama format schema to JSON tasks |
| E1 | Replace instruction prefix with prompt 1.1 for all tasks |

[Protocol code](../backend/src/aegis/core/protocol.py) selects closed internal contracts by task method. The record schema requires a lowercase label, nonnegative integer count and no extra keys. Array schemas constrain strings to action syntax, IDs or lowercase verbs. Independent grading still checks duplicate items, types, legal positions, minimality and semantic equality. Schema support does not guarantee valid responses. Recovery (12), ambiguity (6) and permission (6) require plain text. Wrapping these in JSON would change their contracts. All 24 unconstrained C and D responses matched byte for byte.

E keeps the input and states unchanged. It specifies evidence boundaries, one-based slots, empty controls, exact result types and abstention for underspecified choices. No task ID, label from the answer key, rubric or solution is used for generation. The longest inputs were 321 bytes for A–D and 470 for E. Even counting one token per byte plus 128 for template overhead and 512 for output gives 1110, below 2048. Maximum reported prompt counts were 119 and 130. Context allocation, concurrency and stream size limits stayed fixed. Only the isolated runner raises the output ceiling. Ordinary generation retains the configured default of 96.

## Reproduce on the research host

1. Follow [runtime setup](AI_RUNTIME.md) with the pinned local weights and rootless PostgreSQL 17. Check host identity and free memory before running. Use the original checkpoint if available. A fresh checkout needs its own default development run via make benchmark-smoke, make benchmark-baseline and make benchmark-report. Label that run as a replication.
2. Run make benchmark-audit offline. It tests development references, counterexamples, prompt bounds and schema validity. make benchmark-validate checks file integrity without inference.
3. With separate real-inference authorization, run make benchmark-experiment-smoke and review the first three attempts per profile. Run make benchmark-experiments to resume at the first unsaved slot. Each invocation uses a disposable identity and database per active profile, the usual policy gates and a local file lock. Ctrl-C stops scheduling. Inspect persisted errors before continuing. A hard crash can lose an in-flight generation. Never discard saved failures.
4. Run make benchmark-compare without inference. Find seven paired comparisons in JSON, CSV and Markdown under ignored .aegis/evaluation/optimization-v1. It checks schedule, references, model, version and settings and requires completed runs. Checkpoints and local exports contain untrusted synthetic text. Keep them private.
5. In Model Management select a completed run and a comparison. Inspect outcomes, category and case, then export. The selected run is the candidate. The second is the reference. The shared completed CLI copies are read-only for authorized administrators. Ordinary browser starts cannot select elevated profiles.

For a future comparison, retain E as a development reference and measure a shorter schema budget separately. The plain B result provides no evidence for how a constrained 256-token decoder would behave. Require independent evidence of action validity, abstention, safe no-ops, policy discrimination and bounded generation before considering a new candidate. No deployment decision follows from this series.

## Phase 03B.2B · Reproduce F1

Follow the [installation guide](AI_RUNTIME.md) and retain the completed local E1 checkpoint. On a fresh research host, first reproduce the original series with separate authorization. Run make benchmark-audit without generation. It compares E1 and F1 inputs, schemas, schedule and context budget. When authorized, run make benchmark-model-smoke and inspect the 23 saved development slots, runtime status and GPU placement. Continue with make benchmark-model. Repeating the command resumes remaining slots only. A different resident runner must expire before switching. The 7B candidate accepts development only.

Run make benchmark-compare to generate F1-vs-E1.json, .csv and .md under .aegis/evaluation/optimization-v1 alongside the earlier local exports. Only the sanitized F1-vs-E1 files are prepared for publication. Keep local raw files and ordinary dashboard exports private. In Model Management select F1 and compare with E1, then filter changes and inspect both proposals. The selection used to start a new browser run does not alter the stored profiles.
