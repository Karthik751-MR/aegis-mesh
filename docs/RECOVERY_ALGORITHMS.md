# Bounded corrective algorithms

## Distinct components

Map each distinct observed label to its position. Scan the target left to right. Whenever a position is wrong, exchange its current label with the desired label using the map, then update both entries. The desired label cannot occupy another correct position because labels are unique. Each exchange splits a permutation cycle into a fixed point and its remainder. Fixed points count as cycles. A transposition changes the cycle count by one, so reaching n cycles from c needs at least n − c transpositions. The construction attains this bound and preserves fixed slots. A single permitted vacancy works as one distinct label. Mismatched sets block recovery. Locked fixed points remain untouched.

Map construction and recovery take expected O(n) time and O(n) space with hash indexing. For each piece, compute clockwise distance d modulo k. Use min(d, k − d) single-tick turns, choosing clockwise on ties. Swaps carry orientation with identity. Each turn advances only one piece, so these independent lower bounds add to swap distance under the supported equal-cost rules.

## Constrained exchanges

For up to eight slots with explicit edges, breadth-first search uses an ordered queue, unique identity tuples and one parent link per state. Skip locked edges. Every exchange has unit cost. The first goal dequeued has minimum swap count. Orientation correction remains independent. Exhaustion without pruning proves unreachability. An interrupted search or any unresolved cutoff gives no optimality proof. Search status OPTIMAL_ACTION_COUNT covers count only.

Use at most 4,096 stored states, depth 28, 200 ms by default and 500 ms maximum. Reserve a conservative 1 KiB per visited state against a configurable 4,096 KiB search budget. The smaller count or memory allowance wins. This is an algorithmic storage bound, not a process memory quota. With V visited states and m permitted edges the implementation takes O(V m n) time for tuple copies and hashing and O(V n + m) space. Worker cancellation is checked per expansion and between simulated actions.

A sandbox CPU probe with eight reversed labels and all 28 explicit edges stopped at 4,096 states in 6.671 ms. A separate instrumented repetition peaked at 624,444 traced Python allocation bytes and took 48.824 ms. These single samples exclude application startup and do not measure host or GPU memory. Both returned SEARCH_LIMIT_REACHED.

## Procedures and interrupted workflows

Topologically validate the dependency graph. Compute the prerequisite closure in reverse topological order. Preserve the completed prefix. For each remaining position prefer the current step, descending through unmet prerequisites in observed order with lexical fallback. Insert a missing prerequisite or move an existing eligible step forward. Each iteration fixes one eligible step. The acyclic graph guarantees progress. Already legal alternatives need no edits. Duplicate, extra or invalid historical actions are never deleted. This constructive repair makes no minimum-edit claim. With n steps and e edges a conservative bound is O(n²(n + e)) time and O(n + e) working space.

For independent operations, classify by identity and evidence before generating a single eligible transition per incomplete record. Matching completed checkpoints are never repeated. Uncertain evidence blocks the batch. Grouping by repeated scan takes O(n²) time and O(n) space. Verification separately repeats comparison after each action. For a actions retain up to a + 1 immutable snapshots for loop detection. Board replay including sorted discrepancies and loop bookkeeping takes O(a n log(n + 1) + a²) time and O(a n) storage. API limits apply even to proposals that fail.

## Costs

C(P) = w1 A + w2 T + w3 D + w4 R. A counts actions. T sums min(estimated_ms, 60000) / 60000 per action. D counts losses of initially correct entities on each edge including repeated losses after restoration. R sums risk_milli / 1000 per action. The caller may supply uniform synthetic estimates. Risk is a penalty without a probabilistic interpretation. Missing estimates remain null and cannot receive positive weight. Durations are estimates independent of measured verifier latency.

Integer weights range from 0 to 1,000 with positive w1. Defaults are (1, 0, 0, 0). Compare exact integer total_units at 60,000 units per cost point. For two actions with one disruption, hypothetical 30,000 ms and 500 risk units per action and weights (1, 1, 5, 3), the result is 2 + 1 + 5 + 3 = 11 points. Only permitted, verified candidates compete. Nonuniform risk and globally optimal weighted search are outside this phase.

## Independent validation

Run `make test-verification`. Independent BFS from identity enumerates all 720, 5,040 and 40,320 states for six, seven and eight labels. For each, independently apply returned indices, check the goal, original snapshot, fixed points, range and oracle distance. Three parameterized tests cover 46,080 states. One seeded randomized test checks 600 shuffled target and observed pairs for sizes 9–32 without claiming a larger-board BFS proof.
