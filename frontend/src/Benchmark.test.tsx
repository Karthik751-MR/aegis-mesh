import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, test, vi, expect } from "vitest";
import { Benchmark } from "./Benchmark";
import { model, summary, row, detail } from "./benchmark.fixture";
function mount(reply: (path: string, init: RequestInit) => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(reply));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Benchmark user="synthetic" model={model} />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
test("empty, progress and cancellation", async () => {
  mount(async (path, init) => {
    if (init.method === "GET") return Response.json([]);
    if (path.endsWith("runs"))
      return Response.json({ ...summary, attempted: 0 });
    return new Promise((_, reject) =>
      init.signal?.addEventListener("abort", () => reject(Error())),
    );
  });
  expect(await screen.findByText(/No development runs/)).toBeVisible();
  await userEvent.click(screen.getByText("Run development benchmark"));
  expect(await screen.findByLabelText("Benchmark progress")).toBeVisible();
  await userEvent.click(screen.getByText("Stop benchmark"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Stopped");
});
test("history failure", async () => {
  mount(async () => new Response(null, { status: 403 }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "History unavailable",
  );
});
test("inspection, category filter and CSV export", async () => {
  const download = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL() {
        return "blob:test";
      }
      static revokeObjectURL() {}
    },
  );
  mount(async (path) =>
    Response.json(
      path.endsWith("runs") ? [summary] : path.includes("?") ? "csv" : detail,
    ),
  );
  expect(await screen.findByText("<b>B</b>")).toBeVisible();
  expect(screen.getByText("Single-model baseline")).toBeVisible();
  expect(screen.getByText(/Synthetic benchmark fixture/)).toBeVisible();
  expect(screen.queryByText(/a{64}|Ollama test/)).toBeNull();
  await userEvent.selectOptions(
    screen.getByLabelText("Filter category"),
    "permission",
  );
  expect(screen.getByText("Synthetic permission")).toBeVisible();
  await userEvent.click(screen.getByText("Export CSV"));
  expect(download).toHaveBeenCalled();
});
test("compare completed runs", async () => {
  const second = crypto.randomUUID();
  mount(async (path) =>
    Response.json(
      path.endsWith("runs") ? [summary, { ...summary, id: second }] : detail,
    ),
  );
  await userEvent.selectOptions(
    await screen.findByLabelText("Compare with"),
    second,
  );
  expect(await screen.findAllByText("0.0% task accuracy")).toHaveLength(2);
});
test("failure analysis filters and returns from an empty outcome", async () => {
  mount(async (path) =>
    Response.json(path.endsWith("runs") ? [summary] : detail),
  );
  const filter = await screen.findByLabelText("Filter outcome");
  await userEvent.selectOptions(filter, "incomplete");
  expect(screen.getByText("No matching cases.")).toBeVisible();
  await userEvent.selectOptions(filter, "semantic_mismatch");
  expect(screen.getByText("<b>B</b>")).toBeVisible();
});
test("model comparison pairs synthetic outputs and highlights regression", async () => {
  const other = crypto.randomUUID();
  const candidate = {
    ...summary,
    options: {
      ...summary.options,
      model: "qwen2.5:7b",
      profile: "F1",
      limit: 512,
    },
  };
  const prior = {
    ...summary,
    id: other,
    options: { ...summary.options, profile: "E1", limit: 512 },
  };
  mount(async (path) =>
    Response.json(
      path.endsWith("runs")
        ? [candidate, prior]
        : path.endsWith(other)
          ? {
              ...detail,
              run: {
                ...detail.run,
                ...prior,
                rows: [
                  {
                    ...row,
                    answer: { output: "A" },
                    score: { ...row.score, outcome: "correct", semantic: true },
                  },
                  detail.run.rows[1],
                ],
              },
            }
          : {
              ...detail,
              run: { ...detail.run, ...candidate, digest: "b".repeat(64) },
            },
    ),
  );
  await userEvent.selectOptions(
    await screen.findByLabelText("Compare with"),
    other,
  );
  expect(await screen.findByText("Model comparison")).toBeVisible();
  expect(screen.getByText("Regressed 1")).toBeVisible();
  expect(screen.getByText("Still uncredited 1")).toBeVisible();
  await userEvent.selectOptions(
    screen.getByLabelText("Filter change"),
    "Regressed",
  );
  expect(screen.getByLabelText("Filter change")).toHaveValue("Regressed");
  expect(screen.getByText("<b>B</b>")).toBeVisible();
});
