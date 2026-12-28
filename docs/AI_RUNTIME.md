# Local inference in Aegis Core

Core supports two pinned local Qwen text models and a separate [pinned vision model](VLM.md) for fixed synthetic evaluations. The 0.5B verification model remains the default. No account, skill, policy, database or shell feature needs a running inference server. The backend connects on authorized requests only. There is no installation, pull, GPU probe or model load on application startup.

## Fedora setup

Use the existing root .venv and pnpm environment. Run `make doctor` in the ordinary environment first. Run `make ai-doctor` on the host for the NVIDIA driver, CPU, RAM, disk, Python and Ollama checks. The sandbox can connect to a host server while its own hardware counters remain unavailable. The host user needs a working systemd user session for managed start and rootless Podman for the test harness. No camera access, system Python changes, driver upgrade, CUDA toolkit or PyTorch is required.

Check for an existing installation with `command -v ollama`, `ollama --version`, `ollama list` and `ollama ps` if present. Preserve working installations, model stores and services. The default Aegis endpoint is http://127.0.0.1:11435. For a separately managed trusted server on the standard port, explicitly configure AEGIS_AI_BASE_URL=http://127.0.0.1:11434. Verify loopback binding and cloud disablement yourself for a separate service. The application cannot attest its environment.

### Manual installation if absent

Follow the [official Linux guide](https://docs.ollama.com/linux) and [release assets](https://github.com/ollama/ollama/releases/tag/v0.40.25). The following Fedora x86-64 example installs into a new ignored project-local directory from the repository root. Only run it when absent. It requires tar with zstd support. The checksum is the published release SHA-256 for this particular version.

```sh
(
  set -eu
  umask 077
  mkdir -p .aegis/ai
  test ! -e .aegis/ai/runtime
  archive=$(mktemp .aegis/ai/ollama.XXXXXX)
  curl -fL https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-linux-amd64.tar.zst -o "$archive"
  printf '%s  %s\n' 48dae470e2cf4a5d42d36dcf8a9364facef4bd277bf2a7a5e7518a9991d4ef99 "$archive" | sha256sum -c -
  mkdir .aegis/ai/runtime
  tar --no-same-owner -xf "$archive" -C .aegis/ai/runtime
  unlink "$archive"
)
```

No installer script or privileged service registration. The managed launcher prefers .aegis/ai/runtime/bin/ollama and otherwise locates ollama on PATH. Run `make ai-start` in the Fedora user session. The transient unit has a random name and project-specific description. It uses an isolated HOME, separate OLLAMA_MODELS, OLLAMA_NO_CLOUD=1, OLLAMA_NOPRUNE=1, one parallel runner and a single loaded model. It has no boot enablement. Standard output and error of the daemon are discarded. See [Ollama local-only configuration](https://docs.ollama.com/faq). The service remains available after the app closes. `make ai-stop` checks the recorded name and exact unit description and stops only the managed unit. Start it again after logout or reboot if necessary.

### Manual model acquisition

Check `make ai-models` before pulling. The [Qwen 2.5 0.5B registry entry](https://ollama.com/library/qwen2.5:0.5b) is the default. The optional 7B installation is described below. This version is Apache 2.0, GGUF Q4_K_M. No other weights are needed for basic verification. If absent, use the project client against the running managed service from the repository root.

```sh
HOME="$PWD/.aegis/ai/home" OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 .aegis/ai/runtime/bin/ollama pull qwen2.5:0.5b
make ai-models
make ai-status
```

Use the existing ollama executable instead if provided by the host. The verification installation fetched the official registry manifest and its five blobs directly and verified all SHA-256 digests before publishing the local manifest. Both tag and digest are pinned in the adapter. The [manifest](https://registry.ollama.ai/v2/library/qwen2.5/manifests/0.5b) digest is a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67. A changed tag requires separate review. No pull or arbitrary URL endpoint exists in Aegis.

| Measured item | Bytes |
|---|---:|
| Runtime archive, discarded after verification | 1,756,992,961 |
| Runtime installed, allocated disk | 2,751,688,704 |
| Model weights blob | 397,807,936 |
| Model configuration and all layers including weights | 397,821,319 |
| Model store allocated disk including manifest | 397,848,576 |
| Isolated HOME including caches | 32,387,072 |
| Service marker | 4,096 |
| Total allocated under .aegis/ai at verification | 3,181,928,448 |

Artifact sizes exclude HTTP overhead, release metadata and the small license preflight. Cache size can change. Disk figures use du -sB1 on this filesystem. Keep these files out of Git and backups intended for publication.

## Application and commands

After upgrading, run `make db-up` if needed, `make db-migrate`, `make db-check` and restart `make dev`. Sign in and open Model Management. Viewers can see approved metadata. Operators and administrators may send short synthetic prompts. Administrator diagnostics show system-wide counters and runtime-reported residency. Generation can be cancelled. The page refreshes every 15 seconds and offers Check now. Outputs are displayed as inert text. Use synthetic prompts only. Avoid credentials and private documents. The purpose label cannot classify user content.

| Command | Use |
|---|---|
| make ai-doctor | Host environment, executable and NVIDIA driver communication |
| make ai-start / make ai-stop | Manage only the project user unit |
| make ai-status / make ai-models | Inspect server and hardware or filter approved inventory |
| make ai-smoke | One synthetic factual request |
| make ai-benchmark | Two passes over five synthetic tasks |
| make test-ai | Isolated HTTP fixtures, real disposable database and UI tests |
| make test-ai-live | Explicit live Chrome run against the managed server with disposable accounts |

Smoke, benchmark and live browser verification use an isolated test database with baseline policies. They never modify the development identities or use their policy overrides. Administrative CLI diagnostics are for a trusted local OS user. Browser actions always pass through the authenticated API. See [benchmark results](AI_BENCHMARKS.md).

## Configuration

Use the repository .env or process environment. All keys below are prefixed with AEGIS_AI_. Restart the API after configuration changes.

| Key | Default | Constraints |
|---|---|---|
| ENABLED | true | false prevents provider contact |
| PROVIDER | ollama | Only this adapter |
| BASE_URL | http://127.0.0.1:11435 | Literal loopback, port 11435 or 11434 |
| DEFAULT_MODEL | qwen2.5:0.5b | Fixed model and SHA-256 |
| CONNECT_TIMEOUT | 2 s | Positive up to 5 |
| REQUEST_TIMEOUT | 90 s | Positive up to 120 |
| MAX_INPUT_LENGTH | 512 | 1–1024 characters plus conservative UTF-8 context budget |
| MAX_OUTPUT_TOKENS | 96 | 1–256 |
| MAX_CONCURRENT_REQUESTS | 1 | 1–2 per API worker, managed Ollama parallelism stays one |
| CONTEXT_LENGTH | 2048 | 1024–4096 |
| MODEL_KEEP_ALIVE | 60 s | 0–300 |
| LOCAL_ONLY | true | false rejected |

## Troubleshooting and trust

Check service and model separately. A missing executable prevents managed start. A stopped service reports runtime_offline. No approved tag produces an empty inventory. Reject changed digests or remote metadata. A busy generation slot returns 429 immediately. Timeout or failure never automatically retries. A failed governance check or unavailable database prevents inference. After a timeout or cancellation the provider may still complete loading. Check residency before retrying.

Ollama chooses available acceleration. The [running model response](https://docs.ollama.com/api/ps) supplies size and size_vram. Equal nonzero values indicate GPU residency, partial values mixed placement and zero VRAM with a positive loaded size indicates CPU. Missing or inconsistent counters remain unknown. Missing NVIDIA diagnostics alone establish no processor placement. CPU-only use may require a longer timeout. A forced CPU benchmark, direct CUDA application, other operating systems and independent security review remain unverified.

The backend buffers bounded [streamed generation](https://docs.ollama.com/api/generate), validates completion and returns one response. There is no browser stream, tool calling, embedding, orchestration or autonomous action. Local Ollama itself is a separate trust boundary. Loopback and cloud disablement do not authenticate other local processes. Run only on a trusted workstation and keep the browser, server and model store under trusted administration.

## Phase 03B.1 · Fixed experiments
The [Core evaluator](AEGIS_BENCHMARK.md) uses the same adapter, runtime ceiling, pinned inventory and session policies. Only internally constructed trial prompts supply a configurable seed. Ordinary generation retains seed 42. The run protocol checks residency before each attempt and records length stops separately. No inference on application startup. The authorized benchmark stores synthetic outputs in private local research files. Ordinary prompts and responses are excluded.

## Phase 03B.2A

Only the [isolated research protocol](INFERENCE_OPTIMIZATION.md) permits 512 output tokens. Internal trial prompts can select a validated local schema for the Ollama format field. The browser prompt contract accepts neither schemas nor experiment seeds. The existing application Pair validator remains strict. Raw research answers are graded separately so a malformed answer remains observable.

## Phase 03B.2B · Optional 7B installation

Use the existing project service and [official 7B tag](https://ollama.com/library/qwen2.5:7b). Verify its Apache 2.0 license, Q4_K_M quantization and [pinned digest](MODEL_COMPARISON.md) before a separately authorized download. Inspect make ai-doctor, make ai-status and make ai-models on the host first. Skip the pull when installed. Allow space for the 4.68 GB artifact and buffers. The trial machine had 7755 MiB free GPU memory, 8553 MiB available system RAM and ample disk. These are observations, not minimum specifications.

From the repository root, with make ai-start already running and only if the approved tag is absent, use the existing project client.

```sh
HOME="$PWD/.aegis/ai/home" OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 .aegis/ai/runtime/bin/ollama pull qwen2.5:7b
make ai-models
```

The managed service owns the ignored .aegis/ai/models store. No API, dashboard, test or startup path acquires weights. Use AEGIS_SMOKE_MODEL=qwen2.5:7b make ai-smoke for a separately authorized single request. Ordinary smoke still defaults to 0.5B. Select the model explicitly in the verification or development benchmark form. The 512-token research profiles remain isolated from those forms.

A guarded request loads an installed model on demand. Runtime checks the selected tag, digest, metadata and response identity. If another model is resident, generation returns model_in_use. Wait for expiry and check again. Default idle unloading is 60 seconds. A trusted local administrator can configure AEGIS_AI_MODEL_KEEP_ALIVE=0 for immediate release on ordinary generation. Fixed comparisons retain 60 seconds. The inventory check cannot prevent a concurrent out-of-band change. Use the private single-runner service. Never stop another workload to free memory.

On timeout, cancel or load failure, check inventory and memory before resuming. A previously recorded failed slot stays counted. A synthetically verified Linux startup probe handles closed sockets in TIME_WAIT while rejecting active listeners. The real managed restart and 7B smoke are recorded in [measurements](MODEL_COMPARISON.md).

## Playground analysis

The [playground endpoint](API_CONTRACTS.md#playground-proposals) uses the existing runtime limits, pinned registry and structured decoding. Only an explicit request initiates generation. The playground initially selects 7B and allows an explicit 0.5B choice. The historical example requires neither inference nor access to a private checkpoint.

## Visual readiness · 03B.3C.1
[Research descriptors and future acquisition](VISION_MODELS.md) are separate from the two pinned text models. The original [visual boundary](VISUAL_INTELLIGENCE.md) covered metadata alone. Catalog and exercise views work while the runtime is offline.

## Controlled visual inference · 03B.3C.2
The [fixed diagram path](VLM.md) uses one nonstreaming generation at a time on the dedicated port only. It verifies the vision and completion capabilities, family, size, quantization and full pin. An independent status view keeps the vision model out of text selectors. Use make test-vision-inference for mock regressions. Routine tests never start Ollama or download weights.

## Phase 03B.3C.2B · Comparative visual evaluation

The [comparison](VLM_COMPARISON.md) adds one verified 4B vision pin to the isolated service. Use 2,400 MiB decoder and 810 MiB encoder allowances plus 1,024 MiB each for buffers, KV and system reserve (6,282 MiB free GPU cold). The 2B threshold is 4,914 MiB. Both require 2,048 MiB available RAM and warm runs require at least 2,048 MiB free VRAM. No automatic CPU fallback for this experiment. Missing counters and different residents block inference. The existing text path remains available independently. Comparison requests use an eight-second keep-alive. Refresh status after natural unload before changing models.

## Phase 03B.3C.3 · Object suggestions

For [approved object photos](SEMANTIC_REGISTRATION.md), Rewind explicitly selects the existing 4B or 2B pin. The default is 4B. Requests share the existing single inference slot, resource checks, no-cloud loopback adapter and model conflict checks. The 20-second idle keep-alive allows sequential review. Wait for natural release before switching. No background identification or installation. See [measured allocations](OBJECT_EVALUATION.md).
