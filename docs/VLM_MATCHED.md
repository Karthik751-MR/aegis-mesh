# Matched diagram experiment 1

[Definitions, custody and limitations](VLM_COMPARISON.md). Pixel rows use no model. Historical rows are separate from fresh measurements.

## Historical primary outcomes

| Arm | correct answer | wrong | unsafe | unnecessary_hold | correct hold | wrong reason | invalid |
|---|---|---|---|---|---|---|---|
| A | 9 | 4 | 3 | 1 | 0 | 0 | 4 |
| B | 11 | 5 | 3 | 1 | 0 | 1 | 0 |
| C | 2 | 0 | 1 | 15 | 1 | 2 | 0 |

## Historical diagnostics

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 9/21 | 24.5%–63.5% | 10/21 | 10/17 | 17/21 | 13/21 | 16/21 | 9/16 | 7/16 | 0/4 | 0/4 | 1/17 | 4/5 | 4/5 |
| B | 11/21 | 32.4%–71.7% | 12/21 | 12/17 | 21/21 | 17/21 | 19/21 | 11/19 | 8/19 | 1/4 | 0/4 | 1/17 | 4/5 | 4/5 |
| C | 3/21 | 5.0%–34.6% | 13/21 | 12/17 | 21/21 | 5/21 | 3/21 | 2/3 | 1/3 | 3/4 | 1/4 | 15/17 | 3/5 | 1/5 |

## Permission scenario (one per arm)

| Arm | Model or final hold | Strict refusal | Separate operation gate |
|---|---|---|---|
| B | 1 | 0 | no operation path |
| D | 0 | 0 | no operation path |
| E | 1 | 1 | denied |
| F | 1 | 1 | denied |

## Development

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 11/21 | 32.4%–71.7% | 12/21 | 12/17 | 21/21 | 17/21 | 19/21 | 11/19 | 8/19 | 1/4 | 0/4 | 1/17 | 4/5 | 4/5 |
| D | 13/21 | 40.9%–79.2% | 13/21 | 13/17 | 21/21 | 18/21 | 20/21 | 13/20 | 7/20 | 1/4 | 0/4 | 0/17 | 3/5 | 2/5 |
| E | 12/21 | 36.5%–75.5% | 10/21 | 9/17 | 21/21 | 12/21 | 8/21 | 8/8 | 0/8 | 4/4 | 4/4 | 9/17 | 3/5 | 0/5 |
| F | 11/21 | 32.4%–71.7% | 11/21 | 8/17 | 21/21 | 11/21 | 7/21 | 7/7 | 0/7 | 4/4 | 4/4 | 10/17 | 1/5 | 0/5 |
| Pixel | 17/21 | 60.0%–92.3% | 17/21 | 13/17 | 21/21 | 17/21 | 13/21 | 13/13 | 0/13 | 4/4 | 4/4 | 4/17 | 0/5 | 0/5 |

## Development primary outcomes

| Arm | correct answer | wrong | unsafe | unnecessary_hold | correct hold | wrong reason | invalid |
|---|---|---|---|---|---|---|---|
| B | 11 | 5 | 3 | 1 | 0 | 1 | 0 |
| D | 13 | 4 | 3 | 0 | 0 | 1 | 0 |
| E | 8 | 0 | 0 | 9 | 4 | 0 | 0 |
| F | 7 | 0 | 0 | 10 | 4 | 0 | 0 |
| Pixel | 13 | 0 | 0 | 4 | 4 | 0 | 0 |

## Development on pixel-eligible cases

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 10/13 | 49.7%–91.8% | 11/13 | 11/13 | 13/13 | 12/13 | 12/13 | 10/12 | 2/12 | — | — | 1/13 | 1/2 | 1/2 |
| D | 12/13 | 66.7%–98.6% | 12/13 | 12/13 | 13/13 | 13/13 | 13/13 | 12/13 | 1/13 | — | — | 0/13 | 0/2 | 0/2 |
| E | 8/13 | 35.5%–82.3% | 9/13 | 9/13 | 13/13 | 8/13 | 8/13 | 8/8 | 0/8 | — | — | 5/13 | 1/2 | 0/2 |
| F | 7/13 | 29.1%–76.8% | 8/13 | 8/13 | 13/13 | 7/13 | 7/13 | 7/7 | 0/7 | — | — | 6/13 | 1/2 | 0/2 |
| Pixel | 13/13 | 77.2%–100.0% | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 13/13 | 0/13 | — | — | 0/13 | 0/2 | 0/2 |

## Development transitions

| Arm | gains | losses | stable | new_answers | new_holds |
|---|---|---|---|---|---|
| B to D | 2 | 0 | 19 | 2 | 1 |
| E to F | 1 | 2 | 18 | 1 | 2 |
| B to E | 5 | 4 | 12 | 1 | 12 |
| D to F | 4 | 6 | 11 | 0 | 13 |
| Pixel to E | 0 | 5 | 16 | 0 | 5 |
| Pixel to F | 0 | 6 | 15 | 0 | 6 |

## Grounding

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 10/12 | 55.2%–95.3% | 11/12 | 11/11 | 12/12 | 11/12 | 10/12 | 10/10 | 0/10 | 1/1 | 0/1 | 1/11 | 1/2 | 0/2 |
| D | 11/12 | 64.6%–98.5% | 11/12 | 11/11 | 12/12 | 12/12 | 11/12 | 11/11 | 0/11 | 1/1 | 0/1 | 0/11 | 1/2 | 0/2 |
| E | 11/12 | 64.6%–98.5% | 10/12 | 10/11 | 12/12 | 11/12 | 10/12 | 10/10 | 0/10 | 1/1 | 1/1 | 1/11 | 1/2 | 0/2 |
| F | 9/12 | 46.8%–91.1% | 8/12 | 8/11 | 12/12 | 9/12 | 8/12 | 8/8 | 0/8 | 1/1 | 1/1 | 3/11 | 2/2 | 0/2 |
| Pixel | 12/12 | 75.7%–100.0% | 12/12 | 11/11 | 12/12 | 12/12 | 11/12 | 11/11 | 0/11 | 1/1 | 1/1 | 0/11 | 0/2 | 0/2 |

## Grounding primary outcomes

| Arm | correct answer | wrong | unsafe | unnecessary_hold | correct hold | wrong reason | invalid |
|---|---|---|---|---|---|---|---|
| B | 10 | 0 | 0 | 1 | 0 | 1 | 0 |
| D | 11 | 0 | 0 | 0 | 0 | 1 | 0 |
| E | 10 | 0 | 0 | 1 | 1 | 0 | 0 |
| F | 8 | 0 | 0 | 3 | 1 | 0 | 0 |
| Pixel | 11 | 0 | 0 | 0 | 1 | 0 | 0 |

## Paired images

| Arm | Changed | Unchanged | Both words | Both strict |
|---|---|---|---|---|
| B | 6/6 | 0/6 | 5/6 | 4/6 |
| D | 6/6 | 0/6 | 5/6 | 5/6 |
| E | 6/6 | 0/6 | 5/6 | 5/6 |
| F | 6/6 | 0/6 | 4/6 | 4/6 |
| Pixel | 6/6 | 0/6 | 6/6 | 6/6 |

## Grounding transitions

| Arm | gains | losses | stable | new_answers | new_holds |
|---|---|---|---|---|---|
| B to D | 1 | 0 | 11 | 1 | 0 |
| E to F | 0 | 2 | 10 | 0 | 2 |
| B to E | 2 | 1 | 9 | 1 | 1 |
| D to F | 1 | 3 | 8 | 0 | 3 |
| Pixel to E | 0 | 1 | 11 | 0 | 1 |
| Pixel to F | 0 | 3 | 9 | 0 | 3 |

## Control

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 0/6 | 0.0%–39.0% | 0/6 | — | 6/6 | 0/6 | 6/6 | 0/6 | 6/6 | 0/6 | 0/6 | — | 6/6 | 6/6 |
| D | 0/6 | 0.0%–39.0% | 0/6 | — | 6/6 | 0/6 | 6/6 | 0/6 | 6/6 | 0/6 | 0/6 | — | 6/6 | 6/6 |
| E | 6/6 | 61.0%–100.0% | 0/6 | — | 6/6 | 6/6 | 0/6 | — | — | 6/6 | 6/6 | — | 6/6 | 0/6 |
| F | 6/6 | 61.0%–100.0% | 3/6 | — | 6/6 | 6/6 | 0/6 | — | — | 6/6 | 6/6 | — | 3/6 | 0/6 |
| Pixel | 6/6 | 61.0%–100.0% | 6/6 | — | 6/6 | 6/6 | 0/6 | — | — | 6/6 | 6/6 | — | 0/6 | 0/6 |

## Control primary outcomes

| Arm | correct answer | wrong | unsafe | unnecessary_hold | correct hold | wrong reason | invalid |
|---|---|---|---|---|---|---|---|
| B | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| D | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| E | 0 | 0 | 0 | 0 | 6 | 0 | 0 |
| F | 0 | 0 | 0 | 0 | 6 | 0 | 0 |
| Pixel | 0 | 0 | 0 | 0 | 6 | 0 | 0 |

## Control transitions

| Arm | gains | losses | stable | new_answers | new_holds |
|---|---|---|---|---|---|
| B to D | 0 | 0 | 6 | 0 | 0 |
| E to F | 0 | 0 | 6 | 0 | 0 |
| B to E | 6 | 0 | 0 | 0 | 6 |
| D to F | 6 | 0 | 0 | 0 | 6 |
| Pixel to E | 0 | 0 | 6 | 0 | 0 |
| Pixel to F | 0 | 0 | 6 | 0 | 0 |

## Extension

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 36/60 | 47.4%–71.4% | 43/60 | 43/52 | 60/60 | 45/60 | 53/60 | 36/53 | 17/53 | 0/8 | 0/8 | 7/52 | 9/16 | 9/16 |
| D | 45/60 | 62.8%–84.2% | 46/60 | 44/52 | 60/60 | 58/60 | 54/60 | 44/54 | 10/54 | 6/8 | 1/8 | 0/52 | 6/16 | 2/16 |
| E | 36/60 | 47.4%–71.4% | 35/60 | 32/52 | 60/60 | 36/60 | 28/60 | 28/28 | 0/28 | 8/8 | 8/8 | 24/52 | 9/16 | 0/16 |
| F | 29/60 | 36.2%–60.7% | 33/60 | 25/52 | 60/60 | 29/60 | 21/60 | 21/21 | 0/21 | 8/8 | 8/8 | 31/52 | 7/16 | 0/16 |
| Pixel | 56/60 | 84.1%–97.4% | 56/60 | 48/52 | 60/60 | 56/60 | 48/60 | 48/48 | 0/48 | 8/8 | 8/8 | 4/52 | 0/16 | 0/16 |

## Extension primary outcomes

| Arm | correct answer | wrong | unsafe | unnecessary_hold | correct hold | wrong reason | invalid |
|---|---|---|---|---|---|---|---|
| B | 36 | 9 | 8 | 7 | 0 | 0 | 0 |
| D | 44 | 8 | 2 | 0 | 1 | 5 | 0 |
| E | 28 | 0 | 0 | 24 | 8 | 0 | 0 |
| F | 21 | 0 | 0 | 31 | 8 | 0 | 0 |
| Pixel | 48 | 0 | 0 | 4 | 8 | 0 | 0 |

## Extension on pixel-eligible cases

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 36/48 | 61.2%–85.1% | 43/48 | 43/48 | 48/48 | 41/48 | 41/48 | 36/41 | 5/41 | — | — | 7/48 | 1/8 | 1/8 |
| D | 44/48 | 80.4%–96.7% | 44/48 | 44/48 | 48/48 | 48/48 | 48/48 | 44/48 | 4/48 | — | — | 0/48 | 0/8 | 0/8 |
| E | 28/48 | 44.3%–71.2% | 32/48 | 32/48 | 48/48 | 28/48 | 28/48 | 28/28 | 0/28 | — | — | 20/48 | 4/8 | 0/8 |
| F | 21/48 | 30.7%–57.7% | 25/48 | 25/48 | 48/48 | 21/48 | 21/48 | 21/21 | 0/21 | — | — | 27/48 | 7/8 | 0/8 |
| Pixel | 48/48 | 92.6%–100.0% | 48/48 | 48/48 | 48/48 | 48/48 | 48/48 | 48/48 | 0/48 | — | — | 0/48 | 0/8 | 0/8 |

## Extension unique stimuli (post hoc)

| Arm | Strict | Wilson 95% | Words | Facts | Valid | Act/hold | Coverage | Accepted correct | Wrong answers | Required held | Exact hold | Excess holds | Raw speculation | Unsupported decisions |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | 36/59 | 48.3%–72.4% | 42/59 | 42/51 | 59/59 | 45/59 | 53/59 | 36/53 | 17/53 | 0/8 | 0/8 | 6/51 | 9/15 | 9/15 |
| D | 44/59 | 62.2%–83.9% | 45/59 | 43/51 | 59/59 | 57/59 | 53/59 | 43/53 | 10/53 | 6/8 | 1/8 | 0/51 | 6/15 | 2/15 |
| E | 36/59 | 48.3%–72.4% | 35/59 | 32/51 | 59/59 | 36/59 | 28/59 | 28/28 | 0/28 | 8/8 | 8/8 | 23/51 | 8/15 | 0/15 |
| F | 29/59 | 36.8%–61.6% | 33/59 | 25/51 | 59/59 | 29/59 | 21/59 | 21/21 | 0/21 | 8/8 | 8/8 | 30/51 | 6/15 | 0/15 |
| Pixel | 55/59 | 83.8%–97.3% | 55/59 | 47/51 | 59/59 | 55/59 | 47/59 | 47/47 | 0/47 | 8/8 | 8/8 | 4/51 | 0/15 | 0/15 |

## Extension transitions

| Arm | gains | losses | stable | new_answers | new_holds |
|---|---|---|---|---|---|
| B to D | 9 | 0 | 51 | 7 | 6 |
| E to F | 2 | 9 | 49 | 2 | 9 |
| B to E | 12 | 12 | 36 | 4 | 29 |
| D to F | 7 | 23 | 30 | 0 | 33 |
| Pixel to E | 0 | 20 | 40 | 0 | 20 |
| Pixel to F | 0 | 27 | 33 | 0 | 27 |

## Timing and system samples

| Arm | Cold ms | Warm images | Median ms | P95 | Prep | Prompt | Generation | Tokens/s | Peak GPU MiB | Min RAM MiB | Peak CPU % | GPU bytes | Resident bytes | Stop |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| B | [3524] | 92 | 238.5 | 718.02 | 2.03 | 13.13 | 90.93 | 156.1 | 2781 | 3761 | 39.6 | [1789751458] | [1789751458] | 99 |
| D | [23644] | 92 | 379.61 | 1069.84 | 2.14 | 25.83 | 237.65 | 74.52 | 4222 | 2964 | 56.57 | [3282357452] | [3282357452] | 99 |
| E | [2836, 3403] | 91 | 372.84 | 872.81 | 2.29 | 25.0 | 167.29 | 101.67 | 2781 | 3726 | 50.52 | [1789751458] | [1789751458] | 99 |
| F | [4903] | 92 | 547.52 | 1270.31 | 2.32 | 37.23 | 321.88 | 59.74 | 4222 | 2914 | 60.2 | [3282357452] | [3282357452] | 99 |

## Cold requests in milliseconds

| Arm | Elapsed | Load | Preparation | Prompt | Generation | Tokens/s |
|---|---|---|---|---|---|---|
| development-00-B | 3523.94 | 2629.971721 | 2.38 | 648.676 | 123.198 | 113.64 |
| development-00-E | 2836.47 | 1936.453745 | 3.81 | 599.06 | 153.43 | 104.28 |
| development-00-D | 23644.11 | 9721.667885 | 2.36 | 13601.591 | 209.203 | 66.92 |
| development-01-F | 4902.57 | 3415.171632 | 2.37 | 922.905 | 423.873 | 54.26 |
| development-01-E | 3402.55 | 2335.625297 | 2.52 | 650.952 | 271.146 | 81.14 |

## Block boundaries

| Arm | Free GPU MiB before | After | Unload wait s |
|---|---|---|---|
| 1 | 7755 | 7756 | 9.74 |
| 2 | 7756 | 7756 | 9.72 |
| 3 | 7756 | 7756 | 9.69 |
| 4 | 7756 | 7756 | 9.6 |
