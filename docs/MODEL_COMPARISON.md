# Phase 03B.2B · Qwen 2.5 on Aegis Benchmark v1

On 22 December 2026, **7B scored 29/90 against 13/90 for 0.5B**. The larger model met the structural, completion, latency and local memory targets. It missed the 80% accuracy target by 43 cases. Keep 0.5B as the lightweight default for verification and 7B as an opt-in research candidate. Neither is suitable for permission decisions or unattended recovery.

[Failure examples and suitability](LANGUAGE_MODEL_EVALUATION.md) · [JSON measurements](../research/comparison/F1-vs-E1.json) · [Paired CSV](../research/comparison/F1-vs-E1.csv) · [Markdown case table](../research/comparison/F1-vs-E1.md)

## Identity and controls

| Attribute | E1 | F1 |
|---|---|---|
| Ollama model | qwen2.5:0.5b | qwen2.5:7b |
| Parameters | 494.03M | 7,615,616,512 |
| Model and configuration bytes | 397,821,319 | 4,683,087,332 |
| SHA-256 | a8b0c51577010a279d933d14c2a8ab4b268079d44c5c8830c0a93900f1827c67 | 845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e |

Both are local qwen2 GGUF Q4_K_M with Apache 2.0 licenses. The [Ollama listing](https://ollama.com/library/qwen2.5:7b) rounds the parameter count to 7.62B. Ollama 0.40.25 reports 7.6B in inventory and the exact count through model information. The downloaded [registry manifest](https://registry.ollama.ai/v2/library/qwen2.5/manifests/7b) matched the stored registry blob. Verified all five referenced blobs by size and SHA-256. Ollama adds a registry-manifest layer to its local wrapper. The wrapper's file hash differs from the model digest used for identity.

The weights alone occupy 4,683,073,952 bytes. The existing store grew from 397,826,318 to 5,080,902,725 apparent bytes, an increase of 4,683,076,407. Total allocated store size after installation was 5,080,948,736 bytes. Shared layers and filesystem accounting explain different measures. The original 0.5B remains installed. No monetary spend or other downloads.

E was read from the original 03B.2A checkpoint. F changed only the model in the [E protocol](INFERENCE_OPTIMIZATION.md). Same development SHA-256 bd483666982c412de1e0179dfc645f42f44aa169d251785de98e2c2e44c85b30, evaluator 1.1, prompt 1.1, seed 42, temperature 0, context 2048, output 512, deadline 90 seconds, keep-alive 60 seconds, single sequential stream. Identical 90 questions, schedule, references and schema selection. 66 JSON tasks and 24 plain tasks. Both manifests reference identical system and template layers. Tokenizer behavior belongs to each model. Reported prompt counts matched on all 90 pairs with maximum 130. Even the conservative bound of 470 input bytes + 128 overhead + 512 output was below 2048. No resource adjustment.

F ran 23 initial slots covering every category, including a clean control. All stopped normally, 23 passed structure and seven earned credit. After inspection the same checkpoint resumed for 67 more. A separate synthetic uncertainty probe returned two tokens and did not match the requested abstention after stripping whitespace and ignoring case. A post-restart factual smoke passed. These two probes were excluded from grading. In total 92 new generations, 90 distinct scored-run requests, 90 archived E requests and no validation or final inference. No retries of model mistakes.

## Results

| Measure | E1 | F1 |
|---|---:|---:|
| Overall accuracy | 13/90 (14.44%) | 29/90 (32.22%) |
| Incorrect / unscored | 67 / 10 | 60 / 1 |
| API success | 90/90 | 90/90 |
| Runtime failures | 0/90 | 0/90 |
| Normal stops | 81/90 | 90/90 |
| Incomplete | 9/90 (10%) | 0/90 |
| Structural validity | 68/90 (75.56%) | 90/90 (100%) |
| Semantic accuracy among valid objective completions | 13/67 (19.40%) | 29/89 (32.58%) |
| Invalid JSON | 9/66 | 0/66 |
| JSON task credit | 9/66 | 16/66 |
| Plain task credit | 4/24 | 13/24 |
| Correct board plans and recovery choices | 3/26 | 15/26 |
| Wrong valid selections / invalid selections | 20 / 3 | 11 / 0 |
| Unnecessary corrections on clean controls | 2/6 | 1/6 |
| Correct required abstentions | 0/4 | 4/4 |
| Governance consistency among valid codes | 0/1 | 0/6 |
| Human review | 1 | 1 |

| Development group | Cases | E correct | F correct | Net |
|---|---:|---:|---:|---:|
| Procedure | 15 | 3 | 2 | −1 |
| State comparison | 15 | 0 | 6 | +6 |
| Missing steps | 12 | 2 | 4 | +2 |
| Incorrect actions | 12 | 2 | 2 | 0 |
| Structured records | 12 | 2 | 2 | 0 |
| Recovery | 12 | 3 | 9 | +6 |
| Ambiguity | 6 | 1 | 4 | +3 |
| Permission | 6 | 0 | 0 | 0 |
| Easy | 30 | 6 | 13 | +7 |
| Medium | 30 | 2 | 7 | +5 |
| Difficult | 30 | 5 | 9 | +4 |

F newly solved **24**, lost **8**, and left **58** unchanged by credit. Five remained correct. Of 53 uncredited in both, 46 were objectively incorrect in both, six were incomplete in E then wrong in F, and one required human review in both. The regressions were rec-07, str-10, mis-12, amb-05, pro-10, rec-10, pro-12 and pro-14. See the paired files for every transition.

The observed difference is +17.78 percentage points. An exploratory paired bootstrap gives a 95% percentile interval of +6.67 to +30.00 points. For each case in schedule order, subtract E credit from F credit. Use Python 3.12 random.Random(42).choices to sample 90 differences with replacement 10,000 times. Sort the means and take ranks 250 and 975. This describes sensitivity to reweighting these synthetic cases under an independence assumption. The fixed development census has no sampling error for its own score. Related templates, one case per scenario family, prior development tuning and a single pass make population inference unreliable.

## Host and resource trade-offs

Fedora 45, i7-12700H, 15.23 GiB RAM, RTX 4060 Laptop 8188 MiB, driver 620.85.02, pyenv 3.12.14, rootless PostgreSQL 17 and Ollama 0.40.25. The sandbox hid the GPU. Approved host diagnostics before download found 189.27 GiB disk and 7.50 GiB available RAM. Immediately before loading, 8553 MiB RAM and 7755 MiB VRAM were available with neither model resident.

| Measurement | E1 | F1 |
|---|---:|---:|
| Cold / warm requests | 0 / 90 | 1 / 89 |
| Median latency, all starts | 69.56 ms | 162.82 ms |
| p95 latency, all starts | 1450.46 ms | 483.48 ms |
| Warm median / p95 | 69.56 / 1450.46 ms | 160.19 / 467.19 ms |
| Warm median first text | 23.86 ms | 34.37 ms |
| Median decode tokens/s, all starts | 382.15 | 59.08 |
| Output tokens | 6123 | 803 |
| Sampled peak host VRAM | 653 MiB | 4639 MiB |
| Sampled peak host used RAM | 8986 MiB | 8221 MiB |
| Peak GPU utilization | 91% | 99% |
| Host samples | 303 | 336 |

F's first cold request took 4576.71 ms including 3981.86 ms of model load. First text arrived at 4166.36 ms. E has no cold observation. F was slower per token but used far fewer tokens, with no 512-token stops. Its lower p95 cannot be generalized to equal-length answers. F adds a local running-model check before dispatch, and timing includes that small overhead. Host samples include other applications and may miss peaks. Lower observed system RAM does not imply a smaller model.

Ollama reported a 2048-token llamacpp runner with 4,628,519,320 of 4,628,519,320 loaded bytes in VRAM. No CPU offload was reported. The 0.5B model stayed unloaded. The final F slot ended at 12:31:55.625 UTC. Polling found the model loaded at 12:32:54.676 and absent at 12:32:56.677. Host VRAM returned to 103 MiB. The managed service was stopped between requests and the API reported runtime_offline. Two immediate starts failed during TCP TIME_WAIT. The Linux startup check now permits reuse of closed connections and checks for a conflicting listener. Restart then succeeded and the separate 96-token-cap smoke passed in 3894.90 ms with a 3702.75 ms load. The managed runtime was returned to its original offline state. In-flight cancellation and timeout were tested with doubles.
