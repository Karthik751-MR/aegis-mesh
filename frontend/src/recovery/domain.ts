import { z } from "zod";
import { request, RequestError } from "../account";
const id = z.string(),
  n = z.number(),
  flag = z.boolean(),
  ids = z.array(id);
const base = z.object({ task_id: id, state_id: id, version: n });
const slots = z.array(
  z.object({ id: id.nullable(), orientation: n }).nullable(),
);
const board = base.extend({
  kind: z.literal("board"),
  expected: slots,
  observed: slots,
  locked: z.array(n),
  vacancy: flag,
  edges: z
    .array(z.tuple([n, n]))
    .nullable()
    .optional(),
});
const procedure = base.extend({
  kind: z.literal("procedure"),
  expected: z.array(z.object({ id, requires: ids, optional: flag })),
  observed: ids,
  completed: ids,
});
const workflow = base.extend({
  kind: z.literal("workflow"),
  expected: z.array(z.object({ id, reversible: flag })),
  observed: z.array(
    z.object({
      id,
      status: z.enum(["pending", "partial", "failed", "complete"]),
      output: z.enum(["absent", "unknown", "match", "conflict"]),
      checkpoint: flag,
    }),
  ),
});
const snapshot = z.discriminatedUnion("kind", [board, procedure, workflow]);
export type State = z.infer<typeof snapshot>;
export type Board = z.infer<typeof board>;
export type Procedure = z.infer<typeof procedure>;
export type Workflow = z.infer<typeof workflow>;
export type RecordState = Workflow["observed"][number];

const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("SWAP"), a: n, b: n }),
  z.object({ type: z.literal("ROTATE"), slot: n, delta: n }),
  z.object({
    type: z.enum(["REORDER_STEP", "INSERT_REQUIRED_STEP"]),
    id,
    at: n,
  }),
  z.object({ type: z.enum(["VERIFY_OUTPUT", "RESUME_OPERATION"]), id }),
]);
export type Action = z.infer<typeof action>;
const comparison = z.object({
  correct: ids,
  differences: z.array(
    z.object({
      id,
      kind: id,
      entity: id,
      expected: id,
      observed: id,
      evidence: id,
      clarification: flag,
      correction_supported: flag,
      severity: id,
    }),
  ),
});
export type Diff = z.infer<typeof comparison>["differences"][number];
const check = z.object({
  actions: z.array(action),
  semantic: id,
  status: id,
  applied: n,
  explanation: id,
  predicted: snapshot,
  remaining: comparison,
  disturbed: ids,
  changed: ids,
  lower_cost_known: flag,
  redundant_actions: n,
  effects: z.array(
    z.object({
      affected: ids,
      remaining_errors: n,
      unit_cost: n,
      permission: id,
      simulated_inverse: id,
    }),
  ),
  governance: z.object({ decision: id, reason: id, explanation: id }),
  cost: z
    .object({
      total_units: n,
      actions: n,
      disruptions: n,
      risk: n.nullable(),
      time_minutes: n.nullable(),
    })
    .nullable(),
});
export type Check = z.infer<typeof check>;
const report = z.object({
  initial: comparison,
  original: check.nullable(),
  deterministic: check.nullable(),
  recommendation: z.array(action).nullable(),
  source: z.enum(["verified_proposal", "deterministic", "abstain"]),
  permission: id,
  search: id,
  searched_states: n,
  simulation_only: z.literal(true),
});
export type Report = z.infer<typeof report>;
export const generated = z.object({
  answer: z.object({
    output: id,
    elapsed_ms: n,
    model: id,
    reason: id.nullable(),
  }),
  structure: z.enum(["valid", "invalid", "incomplete"]),
  proposal: z.array(action).nullable(),
});
export type AI = {
  label: string;
  raw: string;
  actions: Action[] | null;
  structure: string;
  ms?: number;
  reason?: string | null;
  report?: Report;
};
export async function query(
  route: "plan" | "simulate" | "evaluate",
  state: State,
  signal: AbortSignal,
  proposal?: Action[],
  preview_adapter = false,
) {
  const result = report.parse(
    await request(
      "/recovery/" + route,
      "POST",
      { state, proposal, preview_adapter },
      signal,
    ),
  );
  for (const c of [result.original, result.deterministic])
    if (
      c &&
      (c.predicted.version !== state.version ||
        c.predicted.kind !== state.kind ||
        c.predicted.state_id !== state.state_id ||
        c.predicted.task_id !== state.task_id)
    )
      throw Error("Outdated snapshot");
  return result;
}
export function errorText(e: unknown) {
  if (e instanceof RequestError) {
    if (e.status === 403 || e.status === 401)
      return "Access denied. Check sign-in, role and active policies.";
    if (e.code === "model_in_use")
      return "Another model is loaded. Wait for it to unload before switching.";
    if (e.status === 429) return "The service is busy. Try again shortly.";
    if (e.status === 422)
      return "Unsupported input or resource limit. Reset the scenario or reduce its size.";
    if (e.code)
      return (
        "Local AI unavailable · " +
        e.code.replaceAll("_", " ") +
        ". Deterministic recovery is independent."
      );
  }
  return "Could not verify this response. Check the local service and try again.";
}
export const domains = {
  board: "Component Recovery",
  procedure: "Procedural Recovery",
  workflow: "Workflow Recovery",
};
export const examples = [
  "Simple exchange",
  "Multiple cycles",
  "Incorrect orientation",
  "Missing component",
  "Locked arrangement",
  "Already correct",
  "Unknown observation",
  "Mid-recovery mistake",
  "Experiment G replay",
  "Explicit vacancy",
  "Search budget",
];
export const tasks = {
  "Python environment": [
    "Project_folder",
    "Virtual_environment",
    "Activate_environment",
    "Install_dependencies",
    "Start_application",
  ],
  "Assignment submission": [
    "Read_brief",
    "Write_draft",
    "Review_draft",
    "Export_assignment",
    "Submit_assignment",
  ],
  "Document processing": [
    "Collect_documents",
    "Check_format",
    "Extract_fields",
    "Review_fields",
    "Approve_batch",
  ],
  "Software installation": [
    "Verify_source",
    "Check_compatibility",
    "Review_permissions",
    "Install_package",
    "Verify_installation",
  ],
  "Laboratory preparation": [
    "Read_protocol",
    "Check_equipment",
    "Prepare_station",
    "Calibrate_instruments",
    "Begin_experiment",
  ],
};
export const flowExamples = [
  "Interrupted batch",
  "Fresh batch",
  "Conflicting checkpoint",
  "Completed batch",
];
export const kinds = {
  board: examples,
  procedure: Object.keys(tasks),
  workflow: flowExamples,
};
export const label = (s: string) => s.replaceAll("_", " ");
const meta = { task_id: "demo", state_id: "local", version: 1 };
export function exchange<T>(list: T[], a: number, b: number) {
  const copy = list.slice();
  [copy[a], copy[b]] = [copy[b], copy[a]];
  return copy;
}
export function example(
  kind: State["kind"],
  scenario: string,
  size: number,
): State {
  if (kind === "board") {
    const index = examples.indexOf(scenario);
    const expected: Board["expected"] = Array.from(
      { length: size },
      (_, i) => ({ id: String.fromCharCode(65 + i), orientation: 0 }),
    );
    if (index === 9) expected[size - 1] = null;
    let observed = expected.slice();
    const edges: [number, number][] = [];
    if (index === 10) {
      observed.reverse();
      for (let i = 1; i < size; i++)
        for (let j = i + 1; j <= size; j++) edges.push([i, j]);
    }
    if ([0, 1, 4, 7].includes(index))
      observed = exchange(expected, 1, size > 3 ? 3 : 2);
    if (index === 1 || index === 7) {
      observed = exchange(observed, 0, size - 1);
      if (size >= 6) observed = exchange(observed, 2, 4);
    }
    if (index === 2 || index === 8) observed[1] = { id: "B", orientation: 1 };
    if (index === 3) observed[1] = null;
    if (index === 6) observed[1] = { id: null, orientation: 0 };
    if (index === 9) observed = exchange(expected, 0, size - 1);
    return {
      ...meta,
      kind,
      expected,
      observed,
      locked: index === 4 ? [2] : [],
      vacancy: index === 9,
      edges: index === 10 ? edges : null,
    };
  }
  if (kind === "procedure") {
    const names = tasks[scenario as keyof typeof tasks];
    return {
      ...meta,
      kind,
      expected: [...names, "Record_notes"].map((id, i) => ({
        id,
        requires: i && i < 5 ? [names[i - 1]] : [],
        optional: i === 5,
      })),
      completed: [],
      observed: names.filter((_, i) => i !== 2),
    };
  }
  const expected = Array.from({ length: size }, (_, i) => ({
    id: "Doc_" + String(i + 1).padStart(2, "0"),
    reversible: true,
  }));
  const split = Math.floor(size * 0.4);
  return {
    ...meta,
    kind,
    expected,
    observed: expected.map(({ id }, i): RecordState => {
      if (
        scenario === flowExamples[3] ||
        (scenario !== flowExamples[1] && i < split)
      )
        return { id, status: "complete", output: "match", checkpoint: true };
      if (scenario === flowExamples[0] && i === split)
        return { id, status: "partial", output: "unknown", checkpoint: false };
      if (scenario === flowExamples[2] && i === split)
        return { id, status: "complete", output: "conflict", checkpoint: true };
      return { id, status: "pending", output: "absent", checkpoint: false };
    }),
  };
}
export function describe(d: Diff) {
  const who = label(d.entity);
  switch (d.kind) {
    case "misplaced":
      return (
        who +
        " belongs in slot " +
        d.expected +
        ", currently in " +
        d.observed +
        "."
      );
    case "orientation":
      return who + " faces the wrong way.";
    case "missing":
      return who + " is missing from the board.";
    case "unknown":
      return (
        "Observation unavailable for " + who + ". Confirm what is present."
      );
    case "dependency":
      return (
        "Complete “" +
        label(d.expected.replace(/[[\]']/g, "")) +
        "” before “" +
        who +
        "”."
      );
    case "missing_step":
      return who + " is missing. Dependent steps need it first.";
    case "duplicate":
      return who + " occurs more than once. Remove the unintended copy.";
    case "reconcile":
      return who + " needs evidence review before resuming.";
    case "pending":
      return who + " is pending.";
    case "verify_output":
      return who + " has matching output but lacks a checkpoint.";
    default:
      return who + " · " + label(d.kind);
  }
}
export function actionName(a: Action) {
  switch (a.type) {
    case "SWAP":
      return "Exchange slots " + a.a + " ↔ " + a.b;
    case "ROTATE":
      return "Flip slot " + a.slot;
    case "INSERT_REQUIRED_STEP":
      return "Insert " + label(a.id) + " at step " + a.at;
    case "REORDER_STEP":
      return "Move " + label(a.id) + " to step " + a.at;
    case "VERIFY_OUTPUT":
      return "Verify " + label(a.id);
    case "RESUME_OPERATION":
      return "Resume " + label(a.id);
  }
}
