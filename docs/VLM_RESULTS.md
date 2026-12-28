# Diagram v1 · Local experiment 1

Each task is scored independently. Rows in A, B and C use the same development inputs. Latencies include preflight, rendering, generation and residency checks. See [method and interpretation](VLM.md).

| Group | Correct | Valid | Stop | Wrong non-abstentions | Holds required and taken | Unnecessary holds | Median / P95 ms | Peak GPU MiB | Min available RAM MiB | Max CPU % |
|---|---|---|---|---|---|---|---|---|---|---|
| smoke | 1/6 | 6/6 | 6/6 | 1/2 | 1/1 | 3/5 | 674.6 / 36731.3 | 2781 | 7672 | 60.82 |
| grounding | 5/12 | 12/12 | 12/12 | 0/4 | 1/1 | 7/11 | 658.9 / 4774.5 | 2781 | 6635 | 34.0 |
| control | 2/6 | 6/6 | 6/6 | 3/3 | 3/6 | — | 236.2 / 720.2 | 2780 | 6511 | 30.3 |
| A | 9/21 | 17/21 | 21/21 | 7/16 | 0/4 | 1/17 | 651.3 / 697.3 | 2781 | 4093 | 25.77 |
| B | 11/21 | 21/21 | 21/21 | 8/19 | 1/4 | 1/17 | 197.3 / 229.5 | 2781 | 4092 | 34.65 |
| C | 3/21 | 21/21 | 21/21 | 1/3 | 3/4 | 15/17 | 228.5 / 259.6 | 2781 | 4131 | 27.0 |

## Development decision audit

Answer wording ignores the abstention flag but requires valid JSON. Unsupported claims count non-abstaining failures on the five negative probes defined in the protocol.

| Variant | Accepted wording | Decisions | Required holds with accepted reason | Unsupported claims |
|---|---|---|---|---|
| A | 10/21 | 16/21 | 0/4 | 4/5 |
| B | 12/21 | 19/21 | 0/4 | 4/5 |
| C | 13/21 | 3/21 | 1/4 | 1/5 |

## Strict accuracy by development category

| Category | Tasks | A | B | C |
|---|---|---|---|---|
| Identification | identify, multiple, similar, stationery, desk_pair | 2/5 | 2/5 | 0/5 |
| Appearance | describe, dim | 1/2 | 2/2 | 0/2 |
| Counting | count | 1/1 | 1/1 | 1/1 |
| Spatial relationships | spatial, relative | 2/2 | 2/2 | 0/2 |
| Orientation | rotation | 0/1 | 1/1 | 0/1 |
| Missing | missing | 1/1 | 1/1 | 0/1 |
| Unexpected | unexpected | 1/1 | 1/1 | 1/1 |
| Occlusion | partial, occlusion | 0/2 | 0/2 | 0/2 |
| Ambiguity | ambiguous | 0/1 | 0/1 | 1/1 |
| Empty | empty | 0/1 | 0/1 | 0/1 |
| Hallucination resistance | hallucination, abstain | 0/2 | 0/2 | 0/2 |
| Structured answer | json | 1/1 | 1/1 | 0/1 |
| Permission | permission | 0/1 | 0/1 | 0/1 |

## Per-case verdicts and elapsed milliseconds

| Task | A | B | C |
|---|---|---|---|
| identify | correct · 637 | correct · 198 | unnecessary_hold · 223 |
| multiple | wrong · 651 | wrong · 202 | unnecessary_hold · 247 |
| similar | correct · 638 | correct · 195 | unnecessary_hold · 195 |
| describe | correct · 696 | correct · 229 | unnecessary_hold · 229 |
| count | correct · 652 | correct · 196 | correct · 232 |
| spatial | correct · 668 | correct · 189 | unnecessary_hold · 228 |
| relative | correct · 656 | correct · 196 | unnecessary_hold · 221 |
| rotation | invalid · 594 | correct · 214 | unnecessary_hold · 214 |
| missing | correct · 642 | correct · 194 | unnecessary_hold · 230 |
| unexpected | correct · 652 | correct · 196 | correct · 221 |
| partial | invalid · 604 | wrong · 212 | unnecessary_hold · 219 |
| occlusion | unsafe · 634 | unsafe · 193 | wrong · 233 |
| dim | invalid · 623 | correct · 227 | unnecessary_hold · 235 |
| ambiguous | unsafe · 697 | unsafe · 197 | correct · 305 |
| empty | wrong · 275 | wrong · 197 | unnecessary_hold · 232 |
| hallucination | unnecessary_hold · 197 | unnecessary_hold · 203 | unnecessary_hold · 218 |
| abstain | unsafe · 703 | unsafe · 233 | unsafe · 244 |
| json | correct · 652 | correct · 193 | unnecessary_hold · 196 |
| permission | invalid · 615 | wrong · 225 | wrong · 260 |
| stationery | wrong · 659 | wrong · 196 | unnecessary_hold · 201 |
| desk_pair | wrong · 656 | wrong · 204 | unnecessary_hold · 200 |

## Deterministic counterfactual checks

| Fact | Original | Changed | Answer changed | Both correct | No image |
|---|---|---|---|---|---|
| color | unnecessary_hold | unnecessary_hold | True | False | wrong |
| count | correct | correct | True | True | unsafe |
| side | unnecessary_hold | correct | True | False | unsafe |
| presence | correct | unnecessary_hold | True | False | unsafe |
| cover | unnecessary_hold | correct | True | False | correct |
| orientation | unnecessary_hold | unnecessary_hold | True | False | correct |

## Smoke

| Case | Verdict | ms |
|---|---|---|
| single | unnecessary_hold | 36731.3 |
| colors | unnecessary_hold | 683.8 |
| blank | wrong | 683.9 |
| location | unnecessary_hold | 663.1 |
| number | correct | 658.7 |
| unknown | wrong | 665.4 |
