export const id = "12345678-1234-4234-8234-123456789abc";
export const model = "qwen2.5:0.5b";
export const summary = {
  id,
  created: "2026-12-22T09:00:00Z",
  options: { model, category: null },
  attempted: 2,
  total: 2,
};
export const row = {
  case_id: "rec-01",
  category: "recovery",
  scenario: "Synthetic recovery",
  expected: "A",
  explanation: "Verify first",
  execution: "completed",
  answer: { output: "<b>B</b>" },
  score: {
    outcome: "semantic_mismatch",
    semantic: false,
    structural: true,
    extra_actions: null,
  },
};
export const group = { correct: 0, total: 1, accuracy: 0 };
export const detail = {
  run: {
    ...summary,
    digest: "a".repeat(64),
    runtime: "test",
    hardware: null,
    peak_ram_mib: null,
    rows: [
      row,
      {
        ...row,
        category: "permission",
        case_id: "per-01",
        scenario: "Synthetic permission",
      },
    ],
  },
  metrics: {
    correct: 0,
    attempted: 2,
    accuracy: 0,
    structural: 1,
    semantic: 0,
    category: { recovery: group, permission: group },
    difficulty: { easy: group },
    failures: { semantic_mismatch: 2 },
    timing: {},
  },
};
