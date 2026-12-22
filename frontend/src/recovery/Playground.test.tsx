import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Playground } from "./Playground";
import { example, examples, type State } from "./domain";
import { request } from "../account";

vi.mock("../account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../account")>()),
  request: vi.fn(),
}));
const call = vi.mocked(request);
afterEach(() => {
  cleanup();
  call.mockReset();
});
function open() {
  render(
    <Playground
      user={{
        id: "test",
        email: "",
        display_name: "",
        email_verified: false,
        roles: ["operator"],
        permissions: ["governance.own", "ai.generate"],
      }}
    />,
  );
}
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const slot = (i: number) =>
  screen.getByRole("button", { name: new RegExp("^Slot " + i + ",") });
const report = {
  initial: { correct: [], differences: [] },
  original: null,
  deterministic: null,
  recommendation: [],
  source: "abstain",
  permission: "core.recovery",
  search: "OPTIMAL_ACTION_COUNT",
  searched_states: 0,
  simulation_only: true,
};
it.each([3, 6, 8, 12, 16])("creates independent targets for %i slots", (n) => {
  const s = example("board", examples[0], n);
  expect(s.expected).toHaveLength(n);
  expect(s.observed).not.toEqual(s.expected);
  expect(s.expected[1]).toMatchObject({ id: "B", orientation: 0 });
});
it("keeps locks and references separate across undo and redo", () => {
  open();
  fireEvent.click(slot(2));
  click("Lock");
  fireEvent.click(slot(2));
  expect(
    (screen.getByRole("button", { name: "Flip" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  click("Unlock");
  fireEvent.click(slot(2));
  click("Flip");
  expect(slot(2).getAttribute("aria-label")).toContain("D, down");
  click("Save as reference");
  expect(
    document
      .querySelector(".strip span:nth-child(2)")
      ?.getAttribute("aria-label"),
  ).toContain("D down");
  click("Undo");
  expect(
    document
      .querySelector(".strip span:nth-child(2)")
      ?.getAttribute("aria-label"),
  ).toContain("B up");
  click("Redo");
  expect(
    document
      .querySelector(".strip span:nth-child(2)")
      ?.getAttribute("aria-label"),
  ).toContain("D down");
  click("Reset");
  expect(slot(2).getAttribute("aria-label")).toContain("D, up");
});
it.each(["Remove", "Unknown"])("models %s and resupply", (name) => {
  open();
  fireEvent.click(slot(1));
  click(name);
  expect(slot(1).getAttribute("aria-label")).toContain(
    name === "Remove" ? "empty" : "unknown",
  );
  fireEvent.click(slot(1));
  click("Supply A");
  expect(slot(1).getAttribute("aria-label")).toContain("A, up");
});
it("debounces rapid edits into a single latest snapshot", async () => {
  call.mockResolvedValue(report);
  open();
  click("Add swap");
  click("Add swap");
  click("Add swap");
  await screen.findByText("Target verified");
  expect(call).toHaveBeenCalledTimes(1);
  expect((call.mock.calls[0][2] as { state: State }).state.version).toBe(4);
});
it.each(["cancel", "edit", "switch"])(
  "discards delayed model data on %s",
  async (mode) => {
    let release!: (value: unknown) => void;
    const deferred = new Promise((resolve) => {
      release = resolve;
    });
    call.mockImplementation(async (path) =>
      path === "/ai/recovery" ? deferred : report,
    );
    open();
    await screen.findByText("Target verified");
    click("Ask local AI");
    const signal = call.mock.calls.at(-1)?.[3];
    if (mode === "switch")
      fireEvent.change(screen.getByLabelText("Local model"), {
        target: { value: "qwen2.5:0.5b" },
      });
    else click(mode === "cancel" ? "Cancel analysis" : "Add swap");
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      release({
        answer: {
          output: "stale",
          elapsed_ms: 1,
          model: "qwen2.5:7b",
          reason: "stop",
        },
        structure: "valid",
        proposal: [],
      });
      await deferred;
    });
    expect(screen.queryByText("stale")).toBeNull();
    expect(call.mock.calls.some(([path]) => path.endsWith("evaluate"))).toBe(
      false,
    );
  },
);
it("ignores a superseded plan response even if the transport completes", async () => {
  let resolve!: (value: unknown) => void;
  call
    .mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    )
    .mockResolvedValue(report);
  open();
  await waitFor(() => expect(call).toHaveBeenCalledOnce());
  click("Add swap");
  await screen.findByText("Target verified");
  await act(async () => resolve({ broken: true }));
  expect(screen.getByText("Target verified")).toBeTruthy();
});
