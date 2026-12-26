# Synthetic recognition and observation audit · v1

Fedora, local Chrome, pinned OpenCV.js. Follow the [frozen protocol](ROBUSTNESS_PROTOCOL.md). Run commands individually with free ports. Use `make benchmark-markers` then `make benchmark-markers-contrast` for the historical comparison, `make benchmark-vision-development` for probes and selection, and `make benchmark-vision-robustness` for a locked replication only. VISION lines carry per-case JSON. Group by width, condition and configuration, sum counts and errors, pool frame times and use sorted zero-based index floor(0.95 × n) for P95. The [paired aggregates](robustness-v1.csv) exclude cold starts. No evaluation-driven parameter changes. Later UI withholding is reported separately from the predeclared score.

## Historical replication and diagnosis

All [42 historical conditions](MARKER_BENCHMARK.md) reproduced the original totals. The contrast-only switch preserves historical labels and thresholds. It changes only the detector input, so these comparisons include provisional poses.

| Pipeline | TP / expected | FP / detections | FN | F1 | Correct labels | Abstentions |
| --- | --- | --- | --- | --- | --- | --- |
| Original | 252/262 | 0/252 | 10 | 504/514 | 217/230 | 55/230 |
| Triggered stretch | 258/262 | 0/258 | 4 | 516/520 | 223/230 | 49/230 |

- 640 blur, 3 px. Object 0 and anchors 46 and 47 disappear. No valid plane, 0/6 labels. Global stretch and half-size both miss the same IDs. Additional smoothing loses 49 too. All ten decode at 1280 where the filter covers a smaller fraction of a cell.
- 640 seeded noise. Object 3 missing, 5/6 labels. Gamma recovers it, smoothing loses 1 and 48, halving loses 48. At 1280 all ten decode. The renderer paints the same 5,000 two-pixel squares over three times the image area. Scale and noise density both vary.
- Partial occlusion at each resolution hides the left portion of 0 including its border. One missed sighting per size but 6/6 labels each because withholding is expected. Covered pixels are overwritten. No recovery claim.
- 1280 glare loses all six objects and four anchors, 0/6 labels. The historical renderer washes the entire image with translucent white. Range 238–255 at both sizes leaves recoverable structure. The baseline reads 10/10 at 640×480 and 1280×960, 0/10 at 960×720 and 1280×720, 5/10 at 640×360. The harness reads the native canvas without resizing. In isolated ID 0 probes at either width, both 54 and 108 px wide markers decode at integral origins with 54 or 108 px height but fail at 81 px height (13.5 px cells). A half-pixel vertical offset defeats both previously successful heights. Fractional rasterization under weak contrast interacts with thresholding. Higher resolution alone does not explain the loss. Adaptive constant 3 recovers all ten but loses anchor 47 in 1280 blur. Stretch, gamma and halving each recover all ten on 1280 glare. Extra smoothing recovers none. Solid white at five scales and two widths returns 0/10. Clipped data cannot be restored by a lookup table.

## Development only

Two seeds, 96 scenes per configuration, three frames each. All detected IDs were correct with zero false positives. Center and angle show sums divided by qualifying samples. Ambiguous counts decoded object rows without stable poses.

| Variant | TP/532 | Ambiguous | Center px | Angle ° | Exact/96 | Median/P95 ms |
| --- | ---: | ---: | --- | --- | ---: | --- |
| Raw | 500 | 80 | 329.19/500 | 108.01/420 | 96 | 15.55/22.2 |
| Full stretch | 500 | 80 | 327.27/500 | 131.43/420 | 96 | 17.1/23.2 |
| Gamma 3 | 452 | 92 | 241.66/452 | 27.71/360 | 86 | 21.55/30.6 |
| Blur 0.8 px | 498 | 102 | 368.31/498 | 529.74/396 | 92 | 19.95/32.2 |
| Half scale | 495 | 91 | 664.37/495 | 85.21/404 | 93 | 5.95/10.1 |

Half scale traded localization for speed. Gamma damaged dim cases. Smoothing destabilized noisy ones. The separate five-frame development trial tied raw at 500/532 and 96/96 with median 14.7 vs 14.65 ms. Adopt only the narrow stretch for the demonstrated uniform compression failure. No general adaptive retune, CLAHE or stacked retries. Local enhancement cannot recover overwritten regions and was not separately measured.

## Frozen evaluation

Six new seeds × 24 conditions × two resolutions. Five repeated static frames per configuration, 1,440 timings each. Distinct scenarios share layouts and some selected IDs. These are correlated synthetic tests.

| Metric | Raw | Selected |
| --- | --- | --- |
| Precision and identity accuracy | 1488/1488 | 1500/1500 |
| Recall | 1488/1596 (93.23%) | 1500/1596 (93.98%) |
| F1 | 2976/3084 | 3000/3096 |
| FN, FP, wrong IDs | 108, 0, 0 | 96, 0, 0 |
| Center error px | 896.34/1488 | 888.21/1500 |
| Stable heading error ° | 421.62/1248 | 468.47/1260 |
| Ambiguous sightings | 240/1488 | 240/1500 |
| Exact classification | 286/288 | 288/288 |
| Abstention | 110/288 | 108/288 |
| Correct / unnecessary holds | 108/108, 2/180 | 108/108, 0/180 |
| Coverage and accepted accuracy | 178/288, 178/178 | 180/288, 180/180 |
| Median / P95 ms, unpaced FPS | 14.50 / 20.10, 82.18 | 15.05 / 20.00, 77.92 |

The 96 remaining misses are 72 severe blur, 12 local clipping and 12 partial object. Both raw unnecessary holds were compressed scenes. Mean heading error rose from 0.338° to 0.372° over different eligible sets. No incorrect confident decisions (0/178 and 0/180), false matches (0/180 non-match targets) or false changes (0/216 non-change targets).

Confusion matrix entries are match / change / hold. The last column derives the visible workspace rule from recorded quality and decisions. It excludes all provisional results. This is a policy projection, not another run.

| Target | Raw | Selected including provisional | Workspace |
| --- | --- | --- | --- |
| Match (108) | 107 / 0 / 1 | 108 / 0 / 0 | 96 / 0 / 12 |
| Change (72) | 0 / 71 / 1 | 0 / 72 / 0 | 0 / 60 / 12 |
| Hold (108) | 0 / 0 / 108 | 0 / 0 / 108 | 0 / 0 / 108 |

The selected frame quality × provisional outcome breakdown is Reliable 96/60/24, Degraded 12/12/0, Uncertain 0/0/12, Unavailable 0/0/72. The 24 seemingly reliable holds lack reference IDs. A good frame cannot prove completeness. Workspace coverage is 156/288 (54.17%), accepted accuracy 156/156, incorrect confident 0/156, false matches 0/180, false changes 0/216. Of 132/288 abstentions, 108/108 required holds also count as correct and 24/180 usable targets were withheld. Exact score 264/288. Safety costs coverage. There is no physical success estimate.

## Timing and resources

Clean median/P95 ms (30 samples per cell) changed from 6.8/8.7 to 7.75/11 at 640 and 16.95/20.6 to 17.55/23.6 at 1280. Compressed scenes (60 each) changed from 6.3/8.8 to 7.95/11.5 and 16.15/20.2 to 19/24.4. Timings include readback and tracking, exclude display and pacing. Logical capture timestamps advance by 110 ms in the simulator.

Run `make benchmark-vision-stress` and separately `make benchmark-vision-reliability`. The [mixed run](reliability-stress-v1.csv) alternates 20-frame blocks of normal and glare at 10 Hz in two concurrent pages with five one-minute worker lifetimes each. Cold first frame 618–864 ms. At 640, normal medians 8–8.3 ms, P95 9.8–10.2, glare medians 8.6–8.9, P95 10.5–11.2. At 1280, normal 17.8–18.3 and 20.3–21.9, glare 20–20.2 and 22.3–23.9. Zero count dropouts in 2,981 + 2,982 frames. Throughput 9.90–9.94 FPS. WASM linear memory stayed 128 MiB per worker. Post-GC page heap after disposal moved from about 2.82 to 2.84 to 2.82 MB, zero active workers, zero of 210 weak references retained per page at end. This does not bound native GPU or process memory. Measurements precede the final tile counter and UI suppression changes.

Vite reports a 500.65 kB main bundle (153.28 kB gzip), just over its threshold. Rewind is a separate 51.87 kB chunk. The 10,872.77 kB OpenCV resource uses a URL passed to the dedicated worker on detection. No warning suppression or eager runtime import.

The separate clean stress rerun with hot reload disabled had 0/2,980 and 0/2,982 count dropouts. Minute medians ranged from 6.8–7.3 and 17.1–18.4 ms, P95 from 8.7–9.7 and 20.5–21.9 ms respectively. It exercises scene processing and decoding. The mixed run additionally exercises tracking and the observation guard. Use the frozen paired timings for a closer overhead comparison.
