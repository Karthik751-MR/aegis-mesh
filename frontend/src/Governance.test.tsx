import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, test, vi } from "vitest";
import { Governance } from "./Governance";

function mount() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json([])),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Governance
        user={{
          id: crypto.randomUUID(),
          email: "viewer@example.org",
          display_name: "Viewer",
          email_verified: false,
          permissions: ["governance.own", "consent.manage"],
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
test("viewer has personal controls and no reviewer inbox", async () => {
  mount();
  expect(screen.queryByText("Approval inbox")).toBeNull();
  await userEvent.click(screen.getByText("My requests"));
  expect(await screen.findByText("No records on this page.")).toBeVisible();
  expect(screen.queryByText("Grant once")).toBeNull();
  expect(
    vi
      .mocked(fetch)
      .mock.calls.every(([, options]) => options?.method === "GET"),
  ).toBe(true);
});
test("simulator withholds an unverified response", async () => {
  mount();
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({
      executed: true,
      synthetic: false,
      verdict: { decision: "ALLOW" },
    }),
  );
  await userEvent.click(screen.getByText("Simulator"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Service unavailable",
  );
  expect(screen.queryByText("ALLOW")).toBeNull();
});
test("history failure offers retry and restores an empty page", async () => {
  mount();
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }));
  await userEvent.click(screen.getByText("Events"));
  await userEvent.click(await screen.findByText("Retry"));
  expect(await screen.findByText("No records yet.")).toBeVisible();
});
