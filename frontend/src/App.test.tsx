import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, afterEach, expect, test, vi } from "vitest";
import App from "./App";
const sample = ["core", "ghost", "rewind", "echo"].map((id) => ({
  id,
  status: id === "core" || id === "rewind" ? "partial" : "planned",
  available: [],
}));
const mount = (url = "/") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = false;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.open = true;
    },
  });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      Response.json(
        url.endsWith("/health")
          ? { status: "ok" }
          : url.endsWith("/modules")
            ? sample
            : { name: "Aegis Mesh", version: "0.1.0", phase: 1 },
      ),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
test("shows loading then live metadata", async () => {
  mount();
  expect(screen.getByRole("status")).toHaveTextContent("Connecting");
  expect(screen.getAllByText("Checking status…")).toHaveLength(4);
  await screen.findByText("Backend online");
  expect(screen.getAllByText("Simulation in Core")).toHaveLength(2);
  expect(screen.getByText("Local preview")).toBeVisible();
  expect(screen.getByText("Core services")).toBeVisible();
});
test("opens module preview", async () => {
  mount();
  await userEvent.click(await screen.findByText("Core services"));
  expect(screen.getByRole("heading", { name: "Aegis Core" })).toBeVisible();
});
test("remembers theme across remount", async () => {
  mount();
  await userEvent.click(screen.getByLabelText("Switch to light theme"));
  cleanup();
  mount();
  expect(screen.getByLabelText("Switch to dark theme")).toBeVisible();
  await screen.findByText("Backend online");
});
test("mobile menu closes on navigation", async () => {
  mount();
  await userEvent.click(screen.getByLabelText("Toggle navigation"));
  const dialog = screen.getByRole("dialog");
  await userEvent.click(dialog.querySelector('a[href="/echo"]')!);
  expect(dialog).not.toHaveAttribute("open");
  expect(screen.getByRole("heading", { name: "Aegis Echo" })).toBeVisible();
});
test("invalid payload cannot produce online status", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ status: "ok" }));
  mount();
  await screen.findByText("Invalid response");
  expect(screen.getByRole("alert")).toHaveTextContent("Unexpected API");
});
test("offline and manual recovery", async () => {
  vi.mocked(fetch)
    .mockRejectedValueOnce(new Error())
    .mockRejectedValueOnce(new Error());
  mount();
  await screen.findByText("Backend offline");
  await userEvent.click(screen.getByText("Retry"));
  await screen.findByText("Backend online");
});
test("unknown route returns to overview", async () => {
  mount("/absent");
  await userEvent.click(screen.getByText("Return to overview"));
  expect(screen.getByRole("heading", { name: "Aegis Mesh" })).toBeVisible();
  await screen.findByText("Backend online");
});

test.each([
  ["unavailable", "unknown", "Database unavailable"],
  ["connected", "mismatch", "Connected · Check schema and migrations"],
  ["connected", "current", "Connected · Schema current"],
  ["unconfigured", "unknown", "Database not configured"],
])(
  "shows database %s / %s independently of liveness",
  async (database, schema_status, message) => {
    const original = fetch;
    vi.stubGlobal("fetch", (url: string) =>
      url.endsWith("/readiness")
        ? Promise.resolve(
            Response.json({
              database,
              schema_status,
              ready: schema_status === "current",
            }),
          )
        : original(url),
    );
    mount("/settings");
    await screen.findByText(message);
    expect(screen.getAllByText("Backend online").length).toBeGreaterThan(0);
  },
);

test("guest cannot see account details while identity is pending", async () => {
  const original = fetch;
  vi.stubGlobal("fetch", (url: string) =>
    url.endsWith("/auth/me")
      ? Promise.resolve(Response.json(null))
      : original(url),
  );
  mount("/account");
  expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
  await screen.findByRole("heading", { name: "Sign in" });
  expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute(
    "autocomplete",
    "current-password",
  );
  await userEvent.click(screen.getByLabelText("Show password"));
  expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
});
test("registration rejects mismatched passphrases locally", async () => {
  const original = fetch;
  vi.stubGlobal("fetch", (url: string) =>
    url.endsWith("/auth/me")
      ? Promise.resolve(Response.json(null))
      : original(url),
  );
  mount("/register");
  await userEvent.type(
    await screen.findByLabelText("Display name"),
    "Synthetic",
  );
  await userEvent.type(
    screen.getByLabelText("Email address"),
    "fixture@example.org",
  );
  await userEvent.type(
    screen.getByLabelText("New password", { exact: true }),
    crypto.randomUUID(),
  );
  await userEvent.type(
    screen.getByLabelText("Confirm password", { exact: true }),
    crypto.randomUUID(),
  );
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
});
test("expired account is distinct from service failure", async () => {
  const original = fetch;
  vi.stubGlobal("fetch", (url: string) =>
    url.endsWith("/auth/me")
      ? Promise.resolve(Response.json({}, { status: 401 }))
      : original(url),
  );
  mount("/security");
  await screen.findByText(/Your session ended/);
});
test("late mobile breakpoint notification preserves keyboard navigation", async () => {
  const mobile = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", () => mobile);
  mount("/rewind");
  screen.getByLabelText("Toggle navigation").focus();
  await userEvent.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog");
  mobile.dispatchEvent(new Event("change"));
  expect(dialog).toHaveAttribute("open");
  mobile.matches = false;
  mobile.dispatchEvent(new Event("change"));
  expect(dialog).not.toHaveAttribute("open");
});
