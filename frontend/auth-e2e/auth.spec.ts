import { test, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
let server: ChildProcess;
async function start() {
  if (
    process.env.AEGIS_ENVIRONMENT !== "test" ||
    process.env.AEGIS_DB__NAME !== "aegis_test" ||
    !process.env.AEGIS_DB__PASSWORD ||
    !process.env.AEGIS_DB__PORT ||
    process.env.AEGIS_DB__PORT === "55432"
  )
    throw Error("Run make test-auth");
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
      "--no-proxy-headers",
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
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
const person = () => ({
  email: randomUUID() + "@example.org",
  password: randomUUID(),
});
type Person = ReturnType<typeof person>;
function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}
async function signup(page: Page, user: Person) {
  await page.goto("/register");
  await page.getByLabel("Display name").fill("Morgan Sample");
  await page.getByLabel("Email address").fill(user.email);
  await setPassword(page, user.password);
  await button(page, "Create account").click();
  await expect(page.getByText(/Registration received/)).toBeVisible();
}
async function setPassword(page: Page, password: string) {
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
}
async function signin(page: Page, user: Person, success = true) {
  await page.goto("/login?next=https://example.org");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await button(page, "Sign in").click();
  if (success)
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
  else await expect(page.getByRole("alert")).toContainText("Sign-in failed");
}
async function logout(page: Page) {
  await button(page, "Sign out").click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
}

for (const width of [1440, 375]) {
  test("account journey " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const user = person();
    await page.goto("/register");
    await expect(page.getByLabel("Display name")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("register.png"),
      fullPage: true,
    });
    await signup(page, user);
    await page.goto("/login");
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
    await button(page, "Switch to light theme").click();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    );
    await page.screenshot({
      path: info.outputPath("login.png"),
      fullPage: true,
    });
    await signin(page, user);
    await page.reload();
    await expect(page.getByText("Morgan Sample")).toBeVisible();
    await page.getByText("Edit profile", { exact: false }).click();
    await page.getByLabel("Display name").fill("Rowan Sample");
    await button(page, "Save profile").click();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    await page.getByText("Manage security", { exact: false }).click();
    await expect(page.getByText("This session")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("security.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto("/dashboard");
    await expect(page.getByText("Rowan Sample")).toBeVisible();
    await logout(page);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login\?/);
    await expect(page.getByLabel("Display name")).toHaveCount(0);
  });
}
test("switching accounts isolates the library", async ({ page }) => {
  const a = person(),
    b = person();
  await signup(page, a);
  await signin(page, a);
  await page.goto("/skills");
  await page
    .locator("input[type=file]")
    .setInputFiles("../docs/examples/board.aegis");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/skills") && r.request().method() === "POST",
  );
  await button(page, "Import skill").click();
  expect((await response).status()).toBe(201);
  const [{ skill_id }] = await (
    await page.request.get("/api/v1/skills")
  ).json();
  expect(skill_id).toBeTruthy();
  await expect(page.getByText(/Restore a marked block/)).toBeVisible();
  await logout(page);
  await signup(page, b);
  await signin(page, b);
  await page.goto("/skills");
  await expect(page.getByText("No saved skills yet.")).toBeVisible();
  expect((await page.request.get("/api/v1/skills/" + skill_id)).status()).toBe(
    404,
  );
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Access denied" }),
  ).toBeVisible();
});
test("revoke other device", async ({ page, browser }) => {
  const user = person(),
    other = await browser.newPage();
  try {
    await signup(page, user);
    await signin(page, user);
    await signin(other, user);
    await page.goto("/security");
    await button(page, "Revoke").click();
    await expect(button(page, "Revoke")).toHaveCount(0);
    await other.reload();
    await expect(other).toHaveURL(/\/login/);
    await page.reload();
    await expect(page.getByText("This session")).toBeVisible();
  } finally {
    await other.close();
  }
});
test("password change retires all sessions", async ({ page, browser }) => {
  const user = person(),
    next = person().password,
    other = await browser.newPage();
  try {
    await signup(page, user);
    await signin(page, user);
    await signin(other, user);
    await page.goto("/security");
    await page
      .getByLabel("Current password", { exact: true })
      .fill(user.password);
    await setPassword(page, next);
    await button(page, "Change password").click();
    await expect(page).toHaveURL(/\/login/);
    await other.reload();
    await expect(other).toHaveURL(/\/login/);
    await signin(page, user, false);
    await signin(page, { ...user, password: next });
  } finally {
    await other.close();
  }
});
test("backend interruption and restoration", async ({ page }) => {
  const user = person();
  await signup(page, user);
  await signin(page, user);
  await stop();
  try {
    await expect(
      page.getByRole("heading", { name: "Account service unavailable" }),
    ).toBeVisible();
    await expect(page.getByText("Morgan Sample")).toHaveCount(0);
  } finally {
    await start();
  }
  await expect(page.getByText("Morgan Sample")).toBeVisible();
});

test("temporary database failure hides account data without logging out", async ({
  page,
}) => {
  const user = person();
  await signup(page, user);
  await signin(page, user);
  await page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({ status: 503, json: { code: "unavailable" } }),
  );
  const failure = page.waitForResponse(
    (r) => r.url().endsWith("/auth/me") && r.status() === 503,
  );
  await page.reload();
  await failure;
  await expect(page.getByText("Account service unavailable")).toBeVisible();
  await expect(page.getByText("Morgan Sample")).toHaveCount(0);
  await page.unroute("**/api/v1/auth/me");
  await button(page, "Check again").click();
  await expect(page.getByText("Morgan Sample")).toBeVisible();
  await page.goto("/security");
  await button(page, "Sign out everywhere").click();
  await expect(page).toHaveURL(/\/login/);
});
