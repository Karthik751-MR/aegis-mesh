import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
let server: ChildProcess;
async function start() {
  server = spawn(
    "../.venv/bin/python",
    [
      "-m",
      "uvicorn",
      "aegis.api.app:create_app",
      "--factory",
      "--app-dir",
      "../backend/src",
      "--port",
      "18001",
      "--no-access-log",
    ],
    { stdio: "ignore" },
  );
  await expect
    .poll(async () =>
      fetch("http://127.0.0.1:18001/api/v1/health")
        .then((r) => r.status)
        .catch(() => 0),
    )
    .toBe(200);
  expect(server.exitCode).toBeNull();
}
async function stop() {
  if (server?.exitCode === null && server.signalCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
}
test.beforeAll(start);
test.afterAll(stop);
for (const [width, height] of [
  [1440, 960],
  [1280, 800],
  [768, 1024],
  [360, 800],
]) {
  test("navigation and theme " + width, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveText("Backend online");
    await expect(
      page.getByText("Core services", { exact: true }),
    ).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
      await page.screenshot({
        path: testInfo.outputPath("overview.png"),
        fullPage: true,
      });
    await page.keyboard.press("Tab");
    await expect(page.locator(".shortcuts a").first()).toBeFocused();
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Switch to dark theme" }),
    ).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Backend online");
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
      await page.screenshot({
        path: testInfo.outputPath("light.png"),
        fullPage: true,
      });
    for (const name of [
      "Aegis Ghost",
      "Aegis Rewind",
      "Aegis Echo",
      "Skill Library",
      "Recovery History",
      "Model Management",
      "Governance",
      "Settings",
      "Overview",
    ]) {
      if (width <= 800) await page.getByLabel("Toggle navigation").click();
      await page
        .getByRole("navigation")
        .getByText(name, { exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name:
            name === "Overview"
              ? "Aegis Mesh"
              : name === "Aegis Rewind" ||
                  name === "Skill Library" ||
                  name === "Governance" ||
                  name === "Model Management"
                ? "Sign in"
                : name,
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.goto("/unknown");
    await expect(
      page.getByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}
test("unexpected API response", async ({ page }) => {
  await page.route("**/api/v1/modules", (r) => r.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Invalid response");
  await expect(page.getByRole("alert")).toContainText("Unexpected API");
});
test("real API interruption and restart", async ({ page }) => {
  await page.goto("/");
  const status = page.getByRole("status");
  await expect(status).toHaveText("Backend online");
  await stop();
  await expect(status).toHaveText("Backend offline");
  if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
    await page.screenshot({ path: "test-results/offline.png", fullPage: true });
  await expect(page.getByText("Status unknown")).toHaveCount(4);
  await start();
  await expect(status).toHaveText("Backend online");
  await expect(page.getByText("Simulation in Core")).toHaveCount(2);
  await expect(page.getByText("Local preview", { exact: true })).toBeVisible();
});
