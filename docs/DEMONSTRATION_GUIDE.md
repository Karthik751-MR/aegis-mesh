# Demonstrating recovery

## Before presenting

Use the [Fedora setup](../README.md) with dependencies installed, PostgreSQL configured at revision 0004 and an existing operator or administrator. Run `make db-up`, `make db-check` and `make dev`. Follow the database guide if a migration is pending. Sign in at [Recovery Playground](http://127.0.0.1:5173/recovery). New registrations have viewer access only. Use Present for larger labels and reduced navigation. Browser fullscreen is optional.

The entire script works offline with local PostgreSQL, API and UI. For live inference on an already provisioned machine, run `make ai-start` and `make ai-status` separately. Ask local AI is the only playground control that requests generation. The recorded example works without Ollama.

## Sixty seconds for judges

| Time | Show and explain |
|---|---|
| 0–10 s | Choose Experiment G replay. The target is A B C. B is upside down. |
| 10–25 s | Click Replay Experiment G. Point to the historical 7B swap of slots 2 and 3. Core permits simulation but rejects the result. |
| 25–40 s | Preview AI outcome. The swap disturbs C and leaves three discrepancies. Compare the verified alternative. Both plans cost one action. Close the preview. |
| 40–50 s | Apply next. Only B flips. Target verified describes this simulated board. |
| 50–60 s | Select Mid-recovery mistake, Apply next and Add swap. The old plan expires. Play recovery to see the new plan finish. |

## Five-minute technical walkthrough

1. **0–1 minute.** Start at Simple exchange with six slots. Select slots 2 and 4 by keyboard. Undo and use Preview next to compare observations and predictions. Apply next. Open Session timeline and restore an earlier observation. Show that it gets a fresh version.
2. **1–2 minutes.** Run the recorded example above. If the runtime is ready, choose Ask local AI separately. Read its actual generation time and status. An empty proposal can be valid JSON while missing the goal. If the model succeeds, compare action counts and explain tie selection. Cancel if generation stalls.
3. **2–3 minutes.** Select Mid-recovery mistake. Play recovery, then Add swap just after the first step. Check the outdated message and preserved correct pieces. Resume. In Technical mode inspect the effects. Choose Search budget to show an inconclusive search. Return to Simple exchange and toggle Adapter policy preview to see a verified candidate withheld. Turn it off.
4. **3–4 minutes.** Choose Procedural Recovery. Python environment lacks activation. Preview and insert it. Add optional notes and move them up. A valid alternative remains accepted. Duplicate a step to trigger review. Restore procedure.
5. **4–5 minutes.** Choose Workflow Recovery and Fresh batch. Start processing, then Interrupt next. Filter by Review. Confirm match for the partial record to simulate matching evidence. Return to All, verify the checkpoint with Apply next and resume. Observe how completed document IDs stay out of the remaining plan. Reset demonstration.

## If something goes wrong

- If access is denied, check sign-in, role and the current recovery policy. Adapter preview may also withhold a plan. No simulation supplies missing consent.
- If no analysis arrives, check the local API and database, then Recalculate. For missing or unknown observations supply evidence. Unlock a constrained tile before editing it.
- If generation is unavailable, keep using deterministic planning or historical replay. Check the selected pin and idle runner with `make ai-status`. Wait for a busy runner to unload. Do not evict another service.
- Stop retains the latest state. Undo restores the previous snapshot. Reset reloads the example. Exit presentation to return to normal navigation. Ctrl+C stops the development processes. Use `make ai-stop` only for the managed runtime you started.

## Rewind · Synthetic reliability walkthrough

With the configured database running, use `make dev` and open [Rewind](http://127.0.0.1:5173/rewind) → Object tracking. Keep default four anchors and tolerances. Activate **Start reliability demo & remember**. Observe a stable six-object reference, a change to #0, a pause under local glare, then a fresh displacement. Choose **Restore scene** for an observed match. Try **Combine visual disturbances** with Rotate or Exchange. Restore image quality removes the sliders' effects while preserving the selected change. Stop demo clears the arrangement. See [manual acceptance](OBSERVATION_QUALITY.md) for a separate authorized session.

## 03B.3C.1 · Named objects
Follow [the synthetic registration walkthrough](VISUAL_INTELLIGENCE.md#register-and-demonstrate). Compare manual names with fixture labels, then open Model Management → Vision readiness → Diagram 21 as an administrator. Inspect the deliberately incorrect simulated answer. No downloads or hardware are needed.

## Phase 03B.3C.2 · Synthetic visual inference

On the provisioned host start the managed service with make ai-start and sign in as administrator. Open Model Management → Vision readiness. Select a Development example. Compare the fixed simulated answer to the exact PNG below. Check the installed digest and wait for other models to unload. Choose Evaluate diagram, inspect the decision and expand Original model output. Change diagrams or cancel to discard pending work. Historical comparison shows two recorded counting cases without new generation. Never use private images. Stop your own idle service with make ai-stop. See [measured limitations](VLM.md).

## Phase 03B.3C.2B · Comparative visual evaluation

As administrator, open Model Management → Vision readiness → Diagram 1. Expand Demonstration for a measured offline replay. For a separately authorized live demonstration, start the dedicated service. Choose E and evaluate the diagram. Inspect the observation, foreground evidence, decision, governance and original JSON. Switch to F, wait for the previous resident to expire and refresh before evaluating. Both results stay visible for the same diagram. Changing diagrams or closing the panel discards them. B and D expose combined suggestions and C retains the earlier prompt. Cancel discards a pending result. Stop only an idle service you started.

## Phase 03B.3C.3 · Review an object change

Follow the [step-by-step object demo](SEMANTIC_REGISTRATION.md). In Rewind choose Object tracking, then Start object demo. Identify and confirm #0, remember the arrangement and replace the picture with Photo 2. Compare identity and review the evidence before deciding. The local historical example is explicitly labeled and cannot change a name. Use Stop demo to clear the session.
