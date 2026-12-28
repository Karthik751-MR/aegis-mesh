# Controlled local visual inference · 03B.3C.2

[Per-case results and counterfactuals](VLM_RESULTS.md) · [Frozen evaluator](VISION_EVALUATION.md) · [Model screening](VISION_MODELS.md)

## Environment and custody · 2026-12-26

Started the project-owned transient user service on Fedora 45, Core i7-12700H, RTX 4060 Laptop, driver 620.85.02, Python 3.12.14. Before installation, 171.57 GiB free disk, 8,762 MiB available RAM out of 15.23 GiB and 7,755 MiB free of 8,188 MiB VRAM. The sandbox hid GPU counters. Authorized host readings and tests used Ollama 0.40.25 on 127.0.0.1:11435, project HOME and models under ignored .aegis/ai, cloud disabled, pruning disabled, one runner and one parallel request. The two pinned text models were installed and unloaded. No change to the 0.5B default.

Verified [official artifact](https://ollama.com/library/qwen3-vl:2b-instruct-q4_K_M) and [generate API](https://docs.ollama.com/api/generate) on 2026-12-26. Single authorized pull of qwen3-vl:2b-instruct-q4_K_M. Compared the registry manifest SHA-256 to the installed inventory and rehashed all five referenced blobs including config. Total content 1,930,568,531 bytes excluding manifest and filesystem overhead. Network overhead was not measured. Model layer 1,108,016,576 bytes, projector 822,540,352 bytes.

| SHA-256 | Value |
|---|---|
| Manifest | afc393e3572c07db0bc84aa460d928a16c75f3fbb9ca9e0dccc4fbd2dafb573e |
| GGUF | bd2179e37645d5435e0214e5399e5997408a7e9685ba527cbb60726e6a32fd99 |
| Projector | 4dc7bc5863d7fc3ad784acf677f72f009ab5fd3758855f1996b678b621817190 |

Runtime reports qwen3vl, Q4_K_M, 1.7B model entry plus CLIP vision encoder with 406,957,056 parameters, qwen3vl_merger, 24 blocks. Completion, vision and tools advertised. Tools are never supplied. Reported context 262,144, limited here to 2,048. No weights distributed.

## Protocol

Use the existing provisioned project installation. Check service ownership, idle model inventory and free resources before a separately authorized new run. Start with an unused checkpoint directory in a clean workspace. Use the host with rootless Podman, sequentially.

```sh
make ai-start
make ai-status
make audit-vision-benchmark
make benchmark-vlm-smoke
make benchmark-vlm-grounding
make benchmark-vlm-development
make benchmark-vlm-report
make ai-stop
```

Stop only a service you started after confirming it is idle. Inspect smoke responses and capacity before proceeding. The separate live test target uses a distinct green square fixture and a private single-use slot. It contributes no benchmark scores. The CLI uses disposable administrators and PostgreSQL through the authenticated API. Under .aegis/evaluation/vlm-v1 each completed response and hardware sample series stays private. Existing slots are skipped. A started slot without a response requires investigation before resumption. Preserve failed attempts and original files. Report regeneration checks identity, rendered hash and frozen score, produces local metrics.json, metrics.csv and results.md without raw output and requires no live service. Only reviewed summaries enter Git. No validation or final access.

Diagram-local-v1 fixes one 320 × 180 PNG per image call. [resvg-py 0.6.0](https://pypi.org/project/resvg-py/) rasterizes trusted SVG without system fonts. Only generated cases reach the renderer. No paths, URLs, uploads, marker data, camera frames, scene graphs or answer keys reach generation. Six separate smoke scenes precede six matched pairs and six image-free controls with identical questions, then 21 frozen development cases in original order, interleaving A, B, C per case. One generation per slot. Temperature 0, seed 42, output limit 96 tokens, no streaming, keep alive 60 s, timeout 90 s. Exact prompts and schema in core/vlm.py and core/vision_evaluation.py.

- A asks for a short JSON answer and boolean abstention.
- B adds only Reply schema decoding.
- C adds visible evidence, uncertainty, permission and no-action instructions to B. Used for smoke, pairs, controls and the interactive exercise to expose its failure modes.

The adapter checks local model identity and residency before and after generation. It blocks conflicting runners without eviction. The existing semaphore serializes work per Runtime. Use one dedicated server and one client at a time. There is no atomic lease against unrelated loopback clients. Budget estimates round the decoder and encoder up to 1,057 and 785 MiB, plus 1,024 MiB each for buffers and KV and 1,024 MiB reserve. Require 2,048 MiB free RAM and full cold GPU fit or at least 2,048 MiB free VRAM for the warm pin. Missing counters block the experiment. The smoke run showed 1,158–1,161 prompt tokens including image processing. Raised the initial planning allowance for image tokens from 512 to 1,280 alongside 768 text tokens before paired testing. No generation parameter changed. Across all 87 slots the largest reported prompt was 1,167 tokens and longest generation 92 tokens.

## Measurements and interpretation

87/87 returned with stop, 0 technical failures, 0 retries. 81 image requests and six image-free requests. Structural validity requires the exact bounded schema including abstention. Semantic correctness uses the original strict evaluator across all trials, counting invalid responses as failures. A non-abstention is a decision. A malformed reply is neither a decision nor an appropriate hold. Human interpretation below never changes automatic scores. No independently human-rated subset.

- Smoke scored 1/6. The model named the triangle, colors and left circle but withheld each answer, reported shapes in a blank scene, counted two correctly and named the cover as a rectangle while abstaining.
- The geometric check derives reference facts directly from generated shape count, x coordinate, rotation, color, presence and cover. Comparison runs after inference only. All 12 answer strings matched the expected facts including unknown behind the cover. All 6/6 pairs changed correctly, 0/6 incorrectly unchanged. Only count passed both decisions (1/6). Seven of eleven answerable images had unnecessary holds. The covered case correctly abstained. No unsupported positive claims on these 12. Without pixels only 2/6 returned the required unknown plus hold. Three asserted unsupported answers and one guessed red while withholding. Evidence of pixel sensitivity is limited to these pairs.
- A to B gained rotation and dim visibility with zero lost passes. Required fields were missing on rotation, partial, dim and permission in A. B fixed the structures, still returned a color for a shape and gave the wrong refusal wording. B to C gained ambiguity and lost identify, similar, describe, spatial, relative, rotation, missing, dim and JSON. Only counting and unexpected objects passed all three. Exact required abstention with accepted reason scored 0/4, 0/4 and 1/4 respectively.
- A narrow hallucination check counts explicit non-abstaining unsupported claims on empty, calculator absent, covered, material and out-of-frame probes. A and B each made 4/5, C made 1/5. C still proposed one object on blank and a rectangle behind the cover while abstaining. All three withheld a correct negative about the absent calculator. A and B guessed fabric, all three described unseen space as a blue circle. These are development probes, not population rates. Book for notebook and missing separators in ordered lists merit human review. Exact wording and abstention account for some losses independently of recognition.
- B achieved the highest strict score, 11/21, with 8/19 incorrect decisions. C scored 3/21 with only 3/21 decisions. None is appropriate for automatic recovery. Compare the previously screened 4B quantization only with fresh authorization, the same tasks and budget checks, paired ordering balanced across variants and explicit review of blank scenes, occlusion and permission. No 4B installation or inference.

## Placement and performance

Every post-call Ollama inventory reported 1,789,751,458 resident bytes and the same size_vram, indicating full reported GPU placement and zero reported CPU model bytes. No independent per-layer or encoder allocation measurement. CPU work and total process memory cannot be inferred from this ratio. Across 1,108 host-wide samples, observed GPU memory peaked at 2,781 MiB, GPU utilization at 100%, CPU utilization at 60.82% and available RAM reached a minimum of 4,092 MiB. Other processes contribute. Sampling may miss peaks. The resident list was empty 65 seconds after the run, then the project service was stopped.

Cold elapsed 36,731 ms, load 16,768 ms, preprocessing 3.68 ms, prompt 19,665 ms and generation 175 ms. Across 80 warm image calls, median 245.6 ms and nearest-rank P95 696.0 ms. Warm median preprocessing 2.01 ms, load 0.71 ms, prompt 11.97 ms, generation 107.39 ms and 152.07 generated tokens/s. Timing excludes database authorization and post-call delivery. Development prompt medians A/B/C were 422.05/6.81/11.60 ms and generation medians 90.66/90.20/116.09 ms. Runtime reuse is plausible because B and C follow A on identical pixels. Do not attribute timing gains to schema decoding. No CPU-only test, physical recognition test or proof of generalization.

## Independent installation check · 2026-12-28

At sign-off the ignored store already contained the package and all 87 experiment slots. The service was offline. Disk had 188.88 GiB free, the host reported 8,514 MiB available RAM and 7,755 MiB free VRAM after managed startup, with no resident model. The sandbox alone could not establish GPU availability. The exact tag required no new transfer. Ollama's local manifest wrapper includes a sixth descriptor for the 1,120-byte registry manifest. Its referenced blob hashes to the pin above. The original manifest and wrapper agree on all five content descriptors. Verified sizes and SHA-256 of all five files again.

After verifying the original trials without regeneration, ran `make test-vision-inference-live` once through the authenticated API. A distinct 320 × 180 synthetic green square produced a valid V-C response with an unnecessary hold. This is a technical pass and a semantic failure. The model was initially unloaded. Elapsed 3,513.05 ms, preprocessing 2.11 ms, runtime load 2,458.52 ms, prompt evaluation 776.09 ms for 1,160 tokens and generation 161.02 ms for 14 tokens (86.95 tokens/s), normal stop. Ollama again attributed 1,789,751,458 of 1,789,751,458 bytes to GPU. Across 42 system samples, GPU memory peaked at 2,775 MiB, CPU utilization peaked at 43.56% and free RAM stayed at or above 8,702 MiB. Verified automatic unload after the 60 s keep-alive and stopped the owned service. This check is separate from Experiment 1. Initialization timings differed substantially between starts. No inference about caching or cold-start distributions follows from two observations.
