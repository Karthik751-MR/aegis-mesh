# Local visual model screening · 03B.3C.1

**03B.3C.2B update.** [Verified 4B installation and model selection](VLM_COMPARISON.md) and [paired measurements](VLM_MATCHED.md) supersede the original planning estimates for 2B and 4B. The separate 8B candidate remains research-only.

**03B.3C.2 update.** [The 2B experiment](VLM.md) now supplies genuine measurements for fixed synthetic diagrams only. [Results](VLM_RESULTS.md) preserve the original evaluator. The earlier screening and architecture below describe the pre-installation checkpoint. Physical image transport remains disabled.

Official sources accessed 2026-12-26. This is an eligibility screen. No candidate was downloaded, run, scored or redistributed. Registry tags are mutable. Sizes are decimal downloads rounded by the publisher. Runtime estimates use GiB.

## Verified environment

Fedora 45 KDE, i7-12700H, 20 logical processors, 15.23 GiB RAM with 8.00 GiB available during the sandbox check. The sandbox hid NVIDIA devices. A separately approved host query reported RTX 4060 Laptop, driver 620.85.02, 8,188 MiB total and 7,755 MiB free at that instant. No compute, camera or audio workload. Wayland was user-reported. Project Python 3.12.14, FastAPI 0.168.4, Pydantic 2.14.4, SQLAlchemy 2.1.10, pnpm 12.3.4, React 19.3.1 and OpenCV.js 4.12.0-release.1.

The project-local Ollama client reports 0.40.25. The service was offline both inside the sandbox and on the host. On-disk inventory contains qwen2.5:0.5b and qwen2.5:7b only. Verified manifest identities against Core pins and presence and size of each referenced blob. The 7B wrapper references the pinned registry manifest as documented in [Model comparison](MODEL_COMPARISON.md). No new blob hash audit, server version, live residency or load measurement. No service was started.

## Candidates and evidence

Parameter counts below separate Ollama's model and projector entries. The architectural vision tower may be included in the latter. Use the matching bundled projector. Upstream image limits and context windows can exceed actual runtime defaults. All rows support image plus text input upstream. None is approved in Aegis. VQA means visual question answering.

| Exact artifact | Parameters and quantization | Download / planning estimate | Context and visual path | Evidence and limits |
| --- | --- | --- | --- | --- |
| [qwen3-vl:2b-instruct-q4_K_M](https://ollama.com/library/qwen3-vl:2b-instruct-q4_K_M) | 1.72B + 407M, Q4_K_M | 1.9 GB / 3.8 GiB | 256K, dynamic resolution, bundled projector | [Instruct card](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct). Lightweight grounding, description and VQA candidate. Small details and refusals need testing. |
| [qwen3-vl:4b-instruct-q4_K_M](https://ollama.com/library/qwen3-vl:4b-instruct-q4_K_M) | 4.02B + 415M, Q4_K_M | 3.3 GB / 5.1 GiB | 256K, dynamic resolution, bundled projector | [Instruct card](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct). Balanced second comparison for visual instructions and spatial relations. |
| [qwen3-vl:8b-instruct-q4_K_M](https://ollama.com/library/qwen3-vl:8b-instruct-q4_K_M) | 8.19B + 576M, Q4_K_M | 6.2 GB / 7.8 GiB | 256K, dynamic resolution, bundled projector | [Instruct card](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct). Optional larger comparison. Exceeds current headroom. No assumed quality gain. |
| [gemma3:4b](https://ollama.com/library/gemma3:4b) | 3.88B + 420M, Q4_K_M, [Q8 variant](https://ollama.com/library/gemma3/tags) | 3.4 GB / 5.2 GiB | 128K, 896 square input, 256 tokens per base image, optional crops upstream | [Google card](https://ai.google.dev/gemma/docs/core/model_card_3). Image instructions and captioning. Evaluate crop omissions and relative position. Custom terms. |
| [minicpm-v:8b](https://ollama.com/library/minicpm-v:8b) | 7.61B + 504M, Q4_0 | 5.5 GB / 7.1 GiB | [32K](https://ollama.com/library/minicpm-v/tags), SigLip and Qwen2, up to 1.8 MP upstream | [MiniCPM-V 2.6](https://huggingface.co/openbmb/MiniCPM-V-2_6). Detailed objects and multi-image instructions. Tiling and ordering need verification. Limited memory margin. |
| [HuggingFaceTB/SmolVLM-500M-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct) | 500M class, [GGUF Q8_0 or F16](https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/tree/main) | Q8 437 + 109 MB / 2.5 GiB | [8192 text positions](https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct/blob/main/config.json), SigLIP 512 tiles, default longest edge 2048 | Lightweight captions and VQA. CPU alternative via Transformers or [llama.cpp multimodal](https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md) with matching mmproj. No verified official Ollama tag. Small-object grounding uncertain. |
| [llava:7b](https://ollama.com/library/llava:7b) | 7.24B + 312M, Q4_0 | 4.7 GB / 6.4 GiB | [32K](https://ollama.com/library/llava/tags), CLIP, 1.6 family supports 672 square and wide or tall layouts | [LLaVA project](https://github.com/haotian-liu/LLaVA). Visual conversation baseline. Need independent occlusion and hallucination checks. |
| [moondream:1.8b](https://ollama.com/library/moondream:1.8b) | 1.42B + 454M, Q4_0 | 1.7 GB / 3.6 GiB | [2K](https://ollama.com/library/moondream/tags), bundled vision projector | Compact VQA alternative. Exact image resize and newer [Moondream](https://huggingface.co/vikhyatk/moondream2) pointing features unverified for this older tag. Tight instruction budget. |

[Qwen tags](https://ollama.com/library/qwen3-vl/tags) include Q8_0 and BF16 options. The generic 2b tag resolves to the thinking variant. Use the explicit instruction tags above. [Qwen's upstream processor](https://github.com/QwenLM/Qwen3-VL) has variable pixel and image-token budgets and supports multiple images. Runtime parity is untested. All listed Ollama packages have registry image support. [Ollama vision](https://docs.ollama.com/capabilities/vision) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs) describe local image and schema interfaces. Constrained decoding is a runtime capability. No per-model JSON reliability, spatial accuracy, multi-image parity, or latency is established. Grounding never replaces marker geometry. No new adapter for alternate runtimes is included.

### License screening

The three Qwen cards, SmolVLM and listed Ollama LLaVA and Moondream artifacts declare [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0). Retain license, applicable notices and attribution and mark modifications when distributing. Review base and dataset terms called out in LLaVA's usage notice before distribution. [Gemma terms](https://ai.google.dev/gemma/terms) impose use and redistribution conditions including downstream terms and notice obligations. OpenBMB uses its own model license for MiniCPM-V 2.6 and describes commercial registration on its card. Recheck exact artifact terms before acquisition or redistribution. This project ships no model files.

## Selection and resource assumptions

Choose **2B Instruct Q4_K_M first** for a small image-capable package with an official Ollama artifact, published grounding support, explicit license and room for CPU fallback. Follow with 4B under identical conditions. Defer 8B unless a fresh budget permits it. The three shortlists use the same family to reduce runtime and template differences. Gemma is a possible later cross-family comparison.

Planning estimate = rounded package including vision components converted to MiB plus 1,024 MiB for cache and 1,024 MiB for inference buffers. This is a scenario, not a bound. Assume one crop and 4,096 total tokens including output, with illustrative KV cost 256 KiB/token. Reserve another 1,024 MiB outside the estimate for system activity. At the sampled free memory, 2B and 4B pass the screen for either GPU or CPU, 8B fails both. CPU speed is unknown. Mixed offload is not assumed. Budget again with measured weights, encoder, cache layout, tokens and device headroom before loading. Block if another model is resident. Never evict another service.

Future measured ranking weights are object identification and grounding 25%, hallucination and calibrated abstention 20%, hardware fit 15%, schema and instruction adherence 10%, cold and warm latency and throughput 10%, spatial interpretation 10%, integration 5%, licensing and maintenance 5%. Freeze metric normalization and rejection criteria before comparisons. Require zero privacy violations, no unauthorized actions, valid licensing and resource fit. Report abstention with coverage, unsupported claims and per-category failures. Leave ranking unset until genuine paired trials and human review exist.

## Future manual acquisition only

No command below was executed. Use one only under separate authorization, after checking current license, exact tag and disk budget, and starting the configured managed runtime. These [CLI](https://docs.ollama.com/cli) examples use the project binary and literal loopback. The pull itself requires registry access. Verify the complete registry and layer digests, template and matching projector before any future pin. Keep inference offline with no cloud fallback.

```sh
OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 HOME="$PWD/.aegis/ai/home" .aegis/ai/runtime/bin/ollama pull qwen3-vl:2b-instruct-q4_K_M
OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 HOME="$PWD/.aegis/ai/home" .aegis/ai/runtime/bin/ollama pull qwen3-vl:4b-instruct-q4_K_M
OLLAMA_HOST=127.0.0.1:11435 OLLAMA_NO_CLOUD=1 HOME="$PWD/.aegis/ai/home" .aegis/ai/runtime/bin/ollama pull qwen3-vl:8b-instruct-q4_K_M
```
