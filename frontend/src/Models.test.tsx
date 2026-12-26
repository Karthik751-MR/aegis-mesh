import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, test, vi, expect } from "vitest";
import { Models } from "./Models";
const info = {
  provider: "ollama",
  version: "0.1.0",
  checked_at: new Date().toISOString(),
  input_limit: 512,
  output_limit: 96,
  context: 2048,
  models: [
    {
      name: "qwen2.5:0.5b",
      digest: "a".repeat(64),
      size_bytes: 397821319,
      loaded: true,
      parameters: "494.03M",
      quantization: "Q4_K_M",
      capabilities: ["text"],
    },
  ],
};
const result = {
  request_id: crypto.randomUUID(),
  output: "<b>Mars</b>",
  elapsed_ms: 12,
  tokens_per_second: 30,
  input_tokens: 20,
  output_tokens: 3,
  reason: "stop",
  first_token_ms: 10,
  load_ms: 1,
  generation_ms: 1,
};
function mount(
  permissions = ["ai.view", "ai.generate"],
  reply: (path: string, init?: RequestInit) => Promise<Response> = async () =>
    Response.json(info),
) {
  vi.stubGlobal("fetch", vi.fn(reply));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Models
        user={{
          id: crypto.randomUUID(),
          email: "viewer@example.org",
          display_name: "Viewer",
          email_verified: false,
          permissions,
          roles: ["viewer"],
        }}
      />
    </QueryClientProvider>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
test("viewer receives approved model metadata only", async () => {
  mount(["ai.view"]);
  expect(screen.getByText("Checking…")).toBeVisible();
  expect(await screen.findByText("Connected")).toBeVisible();
  expect(screen.getByText(/397.82 MB/)).toBeVisible();
  expect(
    screen.getByText("Synthetic model fixture", { exact: false }),
  ).toBeVisible();
  expect(screen.queryByText(/a{64}/)).toBeNull();
  expect(screen.queryByText("Run inference")).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});
test("no role never contacts the service", () => {
  mount([]);
  expect(fetch).not.toHaveBeenCalled();
});
test("missing model suppresses generation", async () => {
  mount(undefined, async () => Response.json({ ...info, models: [] }));
  expect(await screen.findByText(/No approved model/)).toBeVisible();
  expect(screen.queryByText("Run inference")).toBeNull();
});
test("runtime offline", async () => {
  mount(undefined, async () =>
    Response.json({ code: "runtime_offline" }, { status: 503 }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Runtime offline");
});
test("response is inert and measurements visible", async () => {
  mount(undefined, async (path) =>
    Response.json(path.endsWith("generate") ? result : info),
  );
  await userEvent.click(await screen.findByText("Run inference"));
  expect(await screen.findByText(result.output)).toBeVisible();
  expect(screen.getByText(/30 tokens\/s/)).toBeVisible();
});
test("missing GPU counters stay unavailable", async () => {
  mount(["ai.view", "ai.diagnostics"], async (path) =>
    Response.json(
      path.endsWith("status")
        ? info
        : {
            hardware: {
              gpu: null,
              driver: null,
              used_mib: null,
              total_mib: null,
              free_mib: null,
              ram_available_mib: 3456,
              cpu_percent: 17,
              gpu_percent: null,
            },
            residency: "CPU",
            model_vram_bytes: 0,
          },
    ),
  );
  expect(await screen.findByText(/GPU metrics unavailable/)).toBeVisible();
  expect(screen.getByText("17%")).toBeVisible();
  expect(screen.getByText("CPU only")).toBeVisible();
});
test("out of memory", async () => {
  mount(undefined, async (path) =>
    path.endsWith("status")
      ? Response.json(info)
      : Response.json({ code: "insufficient_memory" }, { status: 503 }),
  );
  await userEvent.click(await screen.findByText("Run inference"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Insufficient memory",
  );
});
test("cancel aborts the request", async () => {
  mount(undefined, async (path, init) =>
    path.endsWith("status")
      ? Response.json(info)
      : new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(Error())),
        ),
  );
  await userEvent.click(await screen.findByText("Run inference"));
  expect(screen.getByText("Generating…")).toBeDisabled();
  await userEvent.click(screen.getByText("Cancel generation"));
  expect(await screen.findByRole("alert")).toHaveTextContent("cancelled");
});

test("operator selects the installed candidate without changing the default", async () => {
  let sent = "";
  mount(undefined, async (path, init) => {
    if (path.endsWith("generate")) {
      sent = JSON.parse(String(init?.body)).model;
      return Response.json(result);
    }
    return Response.json({
      ...info,
      models: [
        { ...info.models[0], loaded: false },
        {
          ...info.models[0],
          name: "qwen2.5:7b",
          digest: "b".repeat(64),
          parameters: "7.6B",
          size_bytes: 4683087332,
          loaded: false,
        },
      ],
    });
  });
  const selector = await screen.findByLabelText("Approved model");
  expect(selector).toHaveValue("qwen2.5:0.5b");
  await userEvent.selectOptions(selector, "qwen2.5:7b");
  await userEvent.click(screen.getByText("Run inference"));
  expect(await screen.findByText(result.output)).toBeVisible();
  expect(sent).toBe("qwen2.5:7b");
});
test("a resident model blocks a conflicting request until refreshed", async () => {
  let loaded = true;
  mount(undefined, async () =>
    Response.json({
      ...info,
      models: [
        { ...info.models[0], loaded },
        {
          ...info.models[0],
          name: "qwen2.5:7b",
          digest: "b".repeat(64),
          loaded: false,
        },
      ],
    }),
  );
  await userEvent.selectOptions(
    await screen.findByLabelText("Approved model"),
    "qwen2.5:7b",
  );
  expect(screen.getByText("Run inference")).toBeDisabled();
  expect(screen.getByText(/Waiting for idle unload/)).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
  loaded = false;
  await userEvent.click(screen.getByText("Check now"));
  await screen.findByText("Loaded · None");
  expect(screen.getByText("Run inference")).toBeEnabled();
});
test("visible runtime polls a loaded model then backs off when idle", async () => {
  vi.useFakeTimers();
  try {
    let loaded = true;
    mount(["ai.view"], async () =>
      Response.json({ ...info, models: [{ ...info.models[0], loaded }] }),
    );
    const advance = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    await advance(10);
    expect(fetch).toHaveBeenCalledTimes(1);
    loaded = false;
    await advance(9900);
    expect(fetch).toHaveBeenCalledTimes(1);
    await advance(200);
    expect(fetch).toHaveBeenCalledTimes(2);
    await advance(29000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await advance(1100);
    expect(fetch).toHaveBeenCalledTimes(3);
    for (const [, init] of vi.mocked(fetch).mock.calls)
      expect(init?.method).toBe("GET");
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});
