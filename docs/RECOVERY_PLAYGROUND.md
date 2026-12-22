# Recovery Playground · Phase 03B.4B

Open [Recovery Playground](http://127.0.0.1:5173/recovery) as an operator or administrator. The [demonstration guide](DEMONSTRATION_GUIDE.md) covers startup, timing and troubleshooting. Every change is a synthetic state edit. A green result verifies the displayed simulation only.

## How to read the workspace

The left panel holds evidence and the target. The guide reports Core's findings, the next permitted step and its expected effect. Plan comparison separates the original proposal, the deterministic candidate and Core's choice. A permitted action can fail a target predicate. A correct action can be withheld by policy. Technical mode includes the input, remaining predicates, effects, costs, search result and governance verdicts. Toggle Adapter policy preview to add hypothetical consent or approval requirements.

### Component Recovery

Choose 3, 6, 8, 12 or 16 slots. Drag a chip or select two slots by touch or click. With the keyboard use Tab, Enter, arrows and Enter again. Escape clears selection. The triangle marks orientation. Turn Guides off to hide destination hints and next-action outlines. Select a chip for Flip, Lock, Remove or Unknown. Select an empty or unobserved position and use Supply to provide new evidence. An explicit vacancy participates in exchanges. Missing pieces and unknown observations require human input.

Save as reference explicitly adopts a fully identified arrangement. Shuffle and Add swap change the observation. Reset reloads the selected example, including its reference. Undo and Redo cover both. Search budget loads eight reversed pieces with an explicit exchange graph. The bounded search can stop without proof even though an unrestricted solver can handle the permutation.

### Procedural Recovery

Choose Python setup, assignment submission, document processing, software installation or laboratory preparation. Compare the dependency chain with the editable future sequence. Move, duplicate, remove or add steps. Complete commits the first eligible step to the simulated prefix. Restore procedure reloads the required sequence. Optional notes can move without breaking the chain. Core checks specific ordering predicates and preserves legal alternatives. A valid future schedule says nothing about actual completion.

### Workflow Recovery

Select 10, 20 or 32 simulated documents. Start processing advances one verified transition at a time. Interrupt next creates a partial record. Filter by Review and change evidence to model a failure, conflicting checkpoint, confirmed absence or matching output. A match still needs checkpoint verification. Confirm absent permits simulated resumption of reversible pending work. Only verified matches are excluded as preserved work. Review overlaps other counts.

## Request lifecycle

1. The versioned React workspace in [useLab](../frontend/src/recovery/useLab.ts) immediately edits the observation, cancels playback and invalidates old responses. After 140 ms without another change it calls Core's plan endpoint. The response already includes the authoritative initial comparison, so a separate compare request is unnecessary.
2. Ask local AI explicitly submits a fully known binary board to [Core's constrained decoder](../backend/src/aegis/core/recovery/proposals.py). The playground selects the pinned 7B model by default. The global default remains 0.5B. No solver result, identity or timeline enters the prompt. Generation and recovery checks use the existing session and live policies.
3. A normal, schema-valid response goes to evaluate. Core replays both candidates independently, comparing eligible costs with ties favoring the proposal. The original response remains visible for that analysis, including invalid and incomplete output. Preview AI outcome requests simulate on a copy, including an allowed proposal that misses the goal. The public [Experiment G example](HYBRID_EVALUATION.md) uses the same evaluation path with a labeled recorded swap.
4. Preview next and Apply next recheck the proposed sequence through evaluate and request a single authorized simulate transition. Only Apply or playback adopts its prediction. Playback waits for fresh planning between steps. Pause or Stop retains the last adopted state. Intervening edits, model changes, policy preview changes and history restoration abort outstanding work. Version and abort checks discard late responses.
5. Session timeline entries restore snapshots as new versions. The timeline and undo history each retain at most 60 entries in memory. Reloading or leaving clears them. No model bodies are stored in history or audit.

See [state](STATE_REPRESENTATION.md), [verification](SEMANTIC_VERIFICATION.md), [bounds](RECOVERY_ALGORITHMS.md), [API](API_CONTRACTS.md) and [limitations](KNOWN_LIMITATIONS.md). No migrations, new provider, permission grants, external files or devices are involved.

## Rendered examples · Phase 03B.4C

Use Present to keep the board and guide together. Fullscreen appears when supported. Open Verification details or Inspect selected plan for costs and predictions. Original response contains the unmodified proposal. If another model is resident, wait for idle unload and choose Refresh runtime. Replay Experiment G remains available without live generation.

The six-slot board shows the two misplaced components and Core's one-step correction.

![Dark theme with D and B exchanged on a synthetic board](../frontend/auth-e2e/auth.spec.ts-snapshots/recovery-dark-linux.png)

The historical example shows why a permitted swap can still fail verification.

![Recorded Experiment G proposal and independently verified flip](../frontend/auth-e2e/auth.spec.ts-snapshots/comparison-linux.png)
