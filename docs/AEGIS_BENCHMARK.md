# Aegis Benchmark v1

Phase 03B.1 adds an internal synthetic evaluation to Aegis Core. Read the [methodology](BENCHMARK_METHODOLOGY.md) and [measured development baseline](BENCHMARK_BASELINE.md) together. This is an engineering instrument for comparing future proposals, without any operational authority.

## Run locally

Use repository-root Python 3.12.14 in .venv and locked dependencies. The real commands require rootless Podman with the PostgreSQL 17 image present, a working [local runtime](AI_RUNTIME.md) and the approved Qwen digest already installed. There is no provider fallback or automatic model download. Check the managed service with make ai-status and start it with make ai-start if needed. No camera, microphone or browser capture is involved.

| Command | Effect |
|---|---|
| make benchmark-validate | Verify the public files and any locally supplied private final file. Reports partial coverage explicitly when absent. No inference |
| make test-benchmark | Unit and React fixtures plus real disposable PostgreSQL with a simulated provider |
| make benchmark-smoke | First three slots of the current development run, with real local inference |
| make benchmark-baseline | Continue that same run through 90 slots, one generation per case by default |
| make benchmark-report | Export the current checkpoint locally and register a completed default baseline for administrator inspection |

Inspect the smoke results before continuing. The CLI reuses the existing benchmark's isolated administrator, authentication, FastAPI client and hardware sampler. Each invocation creates and removes its own disposable database, including temporary audit history. It does not inherit development policy overrides. The ordinary dashboard uses the signed-in account and current database policies. Keep the original ten-trial make ai-benchmark separate.

Run the following from the project root for an **additional** experiment. Omit --new to resume with matching options. An already finished run does no further generation. Starting a new run moves the current pointer and preserves previous files.

```sh
PYTHONPATH=backend/src .venv/bin/python -m scripts.evaluate baseline --new --dataset v1 --split development --category comparison --difficulty medium --model qwen2.5:0.5b --trials 1 --seed 42 --limit 96
```

Use v1 with either approved local model for development. The [E/F comparison](MODEL_COMPARISON.md) uses fixed profiles. Omit filters for the full split. Trials range from one through five. Seed is a nonnegative 31-bit integer for both the shuffled order and Ollama. Repeats reuse that seed and order. The token limit cannot exceed the server ceiling. The isolated CLI also supports validation for a future authorized comparison. Never use validation for routine iteration. Final is excluded from every inference option.

## Model Management

Sign in as an administrator and open /models. Inspect the installed model, choose a category or the entire development split, then select Run development benchmark. The progress indicator counts persisted attempts. Stop cancels the current request and prevents scheduling more. Refresh history after an interruption and use Resume run. An old offset fails with 409. A timeout or failed attempt stays recorded. A governance refusal blocks admission and appears as a denial in the UI and governance history, outside trial counts. A paused run can resume once access is restored.

Review the newest 50 runs, including any completed default CLI baselines registered on this workstation. Only the originating administrator sees an ordinary browser run. The comparison selector pairs completed runs with matching category and size. Inspect the exported settings before interpreting differences. The case selector filters synthetic scenarios and shows references, actual inert output, grading outcome, rationale and excess moves where known. Hardware peaks come from explicit CLI sampling. Browser runs have separate live diagnostics. Use JSON for programmatic analysis, CSV for rows with JSON payloads, or Markdown for a summary and failure list. Model text stays inside JSON objects in CSV cells so a leading formula character cannot become a spreadsheet instruction.

## Storage and trust

Core stores one typed JSON checkpoint per run under ignored .aegis/evaluation. Browser files use owners/{account UUID}. The isolated CLI uses cli, exports use the evaluation directory and shared read-only development copies use baseline. No database migration is needed for portable, workstation-local research artifacts. PostgreSQL still owns identity, permissions, policies and audit. Keep this directory private, including backups. No automatic retention or cross-machine synchronization. The final file is irreplaceable from the public manifest alone.

The CLI holds a Fedora file lock. The API targets the existing single-worker deployment with an in-process active-run guard and expected offset. A temporary file replaces the checkpoint after each attempt. An interrupted request without a persisted result may require another generation on resume. No exactly-once guarantee across a crash during compute. Browser disconnect detection can lag. Never treat an output as an action. Only bundled task text and necessary state are passed to the existing local provider. No user-supplied prompt, filename, dataset upload, answer key, evaluator, arbitrary model or remote address can enter the run interface.

## Configuration series

Use the [experiment guide](INFERENCE_OPTIMIZATION.md) for make benchmark-audit, benchmark-experiment-smoke, benchmark-experiments and benchmark-compare. The [case matrix](benchmark-cases.csv) is a sanitized record. Raw research files stay local. In Model Management select two completed runs with matching schedules for paired exports. Filter by primary outcome, including incomplete and runtime error, to inspect the separate structure, semantic and termination fields.
