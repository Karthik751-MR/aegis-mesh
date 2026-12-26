# Four proposed module contracts
Core calls observe(scope) → Snapshot, candidates(diff, capabilities) → typed actions and verify(predicates, freshSnapshot) → evidence through adapters. Core evaluates the evidence. Only Echo accepts apply(approvedOperation) and compensate(approvedInverse). Ghost and Rewind return guidance and wait for human changes.

## Aegis Core
Own identities, grants, consent, skills, memory, checkpoints, audit, UI and the recovery loop. Index reviewed revisions by environment and capability. Bind every run to an immutable revision. A provider exposes probe() → capabilities, device needs and health, then propose(redactedInput, deadline) → typed candidates with source and confidence. Filter by consent, local availability and memory budget, rank by measured latency then stable ID. On timeout, invalid output or insufficient resources use rules or ask for review. Cache no private prompts. Separate language, vision, speech, OCR and similarity capability keys.

## Aegis Ghost
An opted-in demo tab emits only approved control IDs, roles, label keys and before/after page facts. Collapse repeated no-op events, retain demonstrated state-changing steps and have the author confirm prerequisites. Align observed steps to the reference with insertion, deletion and substitution costs. Match stable ID first, then role plus reviewed label aliases and context. On ties ask the user. Highlight a unique target and verify the resulting page fact. A wrong folder in the demo calls for correcting that selection while preserving earlier choices.

## Aegis Rewind
Current scope covers [local preview](CAMERA.md) and [continuous marker tracking and reference comparison](MARKER_VISION.md). The following board adapter is planned.

Map four corner anchors to board coordinates. Quantize marker centers to slots and headings to quarter turns with tolerance bands. Require three consistent unobstructed frames. Occlusion, duplicate IDs and boundary cases yield unknown. Confirm missing pieces separately. Infer occupancy dependencies, reserve a spare slot for cycles, overlay one instruction and rescan. Never drive actuators.

## Aegis Echo
Compare demonstrated input and output metadata, infer candidate grouping and rename templates from approved extracted fields, and show conflicting examples before saving. Skip ambiguous files pending clarification. Bind opaque IDs to local resources. Preview destinations, collisions and report rows. Apply approved operations with a journal and verify content and row keys independently. Resume by reconciliation. Offer inverse actions only while recorded postconditions still hold.
