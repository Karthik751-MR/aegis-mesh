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
type Person = { email: string; password: string };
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
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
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
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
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
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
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

const gov = "/api/v1/governance/";
const headers = { "X-Aegis-CSRF": "1", Origin: "http://127.0.0.1:5174" };
async function governance(page: Page) {
  const user = person();
  await signup(page, user);
  await signin(page, user);
  await page.goto("/governance");
  await expect(
    page.getByRole("heading", { name: "Governance", exact: true }),
  ).toBeVisible();
}
async function confirmAction(page: Page, name: string) {
  await button(page, name).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await button(page, "Confirm").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
function admin() {
  const email = process.env.AEGIS_TEST_REVIEW_EMAIL,
    password = process.env.AEGIS_TEST_REVIEW_PASSWORD;
  if (!email || !password) throw Error("Missing disposable reviewer");
  return { email, password };
}
for (const width of [1440, 768, 360]) {
  test("synthetic decisions and keyboard access " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "mediaDevices", {
        get() {
          throw Error("Unexpected media access");
        },
      });
    });
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await governance(page);
    await button(page, "Simulator").focus();
    await page.keyboard.press("Enter");
    for (const [name, result] of [
      ["Camera access", "REQUIRE CONSENT"],
      ["Permanent deletion", "DENY"],
      ["Rename 50 files", "REQUIRE APPROVAL"],
      ["My own skill", "ALLOW"],
    ]) {
      await page
        .getByRole("combobox", { name: "Scenario", exact: true })
        .selectOption({ label: name });
      await expect(page.locator(".gov-status")).toHaveText(result);
      await expect(
        page.getByText("Synthetic result · Nothing executed"),
      ).toBeVisible();
    }
    expect(await (await page.request.get(gov + "requests")).json()).toEqual([]);
    await button(page, "Switch to light theme").click();
    for (const tab of ["Policies", "Events", "Consents", "My requests"]) {
      await button(page, tab).click();
      await expect(page.getByText("Loading…")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await button(page, "Camera").click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}
test("grant and revoke a session-bound consent", async ({ page }) => {
  await governance(page);
  await button(page, "My requests").click();
  await confirmAction(page, "Camera");
  await confirmAction(page, "Grant once");
  await expect(page.getByText(/Consent · GRANTED/)).toBeVisible();
  await button(page, "Consents").click();
  await confirmAction(page, "Revoke");
  await expect(page.getByText(/Consent · REVOKED/)).toBeVisible();
  const [row] = await (await page.request.get(gov + "requests")).json();
  expect(row.verdict.reason).toBe("INVALIDATED");
  expect(row.verdict.decision).toBe("DENY");
});
test("assigned review, private access, audit and changed revision", async ({
  page,
  browser,
}) => {
  await governance(page);
  const reviewer = await browser.newPage(),
    stranger = await browser.newPage();
  try {
    const saved = await page.request.post("/api/v1/skills", {
      headers,
      data: JSON.parse(
        (await import("node:fs")).readFileSync(
          "../docs/examples/board.aegis",
          "utf8",
        ),
      ),
    });
    expect(saved.status()).toBe(201);
    const { skill_id, body } = await saved.json();
    await button(page, "My requests").click();
    await button(page, "Private draft review").click();
    await confirmAction(page, "Request review");
    await confirmAction(page, "Grant once");
    const [row] = await (await page.request.get(gov + "requests")).json();
    const path = gov + "requests/" + row.id;
    await governance(stranger);
    expect((await stranger.request.get(path)).status()).toBe(404);
    expect(
      (
        await stranger.request.post(path + "/approve", { headers, data: {} })
      ).status(),
    ).toBe(404);
    await signin(reviewer, admin());
    await reviewer.goto("/governance");
    await button(reviewer, "Approval inbox").click();
    await confirmAction(reviewer, "Approve");
    await expect(reviewer.locator(".gov-status")).toHaveText("APPROVED");
    await button(reviewer, "Events").click();
    await expect(
      reviewer.getByText("request approved", { exact: true }),
    ).toBeVisible();
    expect((await (await page.request.get(path)).json()).verdict.decision).toBe(
      "ALLOW",
    );
    body.revision = 2;
    body.history.push({ revision: 2, summary: "Changed" });
    expect(
      (
        await page.request.post("/api/v1/skills/" + skill_id + "/revisions", {
          headers,
          data: body,
        })
      ).status(),
    ).toBe(201);
    expect((await (await page.request.get(path)).json()).state).toBe(
      "INVALIDATED",
    );
  } finally {
    await reviewer.close();
    await stranger.close();
  }
});
test("administrator publishes a versioned resource limit", async ({ page }) => {
  const reviewer = admin();
  await signin(page, reviewer);
  await page.goto("/governance");
  await button(page, "Policies").click();
  const card = page.locator("article").filter({ hasText: "Rename files" });
  await card.getByText("Manage policy").click();
  await card.getByLabel("Resource limit").fill("12");
  await card.getByRole("button", { name: "Review changes" }).click();
  await page.getByLabel("Current password").fill(reviewer.password);
  await button(page, "Confirm").click();
  await expect(card.getByText("echo.rename v2")).toBeVisible();
  await card.getByText("Revision history").click();
  await expect(card.getByText(/v1 · Enabled/)).toBeVisible();
  await button(page, "Simulator").click();
  await page
    .getByRole("combobox", { name: "Scenario", exact: true })
    .selectOption({ label: "Rename 50 files" });
  await expect(page.getByText("Reason · LIMIT")).toBeVisible();
  await page.getByLabel("Affected resources").fill("12");
  await expect(page.locator(".gov-status")).toHaveText("REQUIRE APPROVAL");
});

const liveAI = process.env.AEGIS_TEST_LIVE_AI === "1";
const providerMode = liveAI ? "live Ollama" : "intercepted provider";
test(
  "model management verification and reconnection · " + providerMode,
  async ({ page }) => {
    test.setTimeout(160000);
    await signin(page, admin());
    const api = "/api/v1/ai/";
    let offline = false;
    const mock = {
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
          loaded: false,
          parameters: "494.03M",
          quantization: "Q4_K_M",
          capabilities: ["text"],
        },
      ],
    };
    mock.models.push({
      ...mock.models[0],
      name: "qwen2.5:7b",
      digest: "b".repeat(64),
      parameters: "7.6B",
      size_bytes: 4683087332,
    });
    await page.route("**/api/v1/ai/status", (route) =>
      offline
        ? route.fulfill({ status: 503, json: { code: "runtime_offline" } })
        : liveAI
          ? route.continue()
          : route.fulfill({ json: mock }),
    );
    if (!liveAI) {
      await page.route("**/api/v1/ai/diagnostics", (route) =>
        route.fulfill({
          json: {
            residency: "unloaded",
            model_vram_bytes: null,
            hardware: {
              gpu: null,
              driver: null,
              total_mib: null,
              used_mib: null,
              free_mib: null,
              gpu_percent: null,
              cpu_percent: null,
              ram_available_mib: null,
            },
          },
        }),
      );
      await page.route("**/api/v1/ai/generate", (route) =>
        route.fulfill({
          json: {
            request_id: randomUUID(),
            output: "Mars",
            elapsed_ms: 12,
            tokens_per_second: 30,
            input_tokens: 20,
            output_tokens: 3,
            reason: "stop",
            first_token_ms: 10,
            load_ms: 1,
            generation_ms: 1,
          },
        }),
      );
    }
    await page.goto("/models");
    await expect(page.getByText("Connected", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "qwen2.5:0.5b" }),
    ).toBeVisible();
    await expect(page.getByText(/397.82 MB/)).toBeVisible();
    if (liveAI) await expect(page.getByText(/a8b0c5157701/)).toBeVisible();
    await button(page, "Run inference").click();
    await expect(page.getByText("Mars", { exact: true })).toBeVisible({
      timeout: 100000,
    });
    await expect(page.getByText(/ms elapsed · .*tokens\/s/)).toBeVisible();
    await expect(page.getByText("Aegis Benchmark v1")).toBeVisible();
    await expect(button(page, "Run development benchmark")).toBeEnabled();
    if (!liveAI) {
      for (const name of ["Approved model", "Benchmark model"]) {
        const selector = page.getByRole("combobox", { name, exact: true });
        await expect(selector).toHaveValue("qwen2.5:0.5b");
        await selector.selectOption("qwen2.5:7b");
        await expect(selector).toHaveValue("qwen2.5:7b");
      }
    }
    for (const width of [1440, 768, 360]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    offline = true;
    await button(page, "Check now").click();
    await expect(page.getByText(/Runtime offline/)).toBeVisible();
    expect((await page.request.get("/api/v1/skills")).status()).toBe(200);
    offline = false;
    await button(page, "Check now").click();
    await expect(button(page, "Run inference")).toBeVisible();
    expect(
      (
        await page.request.post(api + "generate", {
          headers,
          data: { text: "x".repeat(513) },
        })
      ).status(),
    ).toBe(422);
  },
);
test("model management denies viewers and enforces disabled inference", async ({
  page,
}) => {
  const user = person();
  await signup(page, user);
  await signin(page, user);
  expect((await page.request.get("/api/v1/ai/diagnostics")).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/v1/ai/generate", {
        headers,
        data: { text: "Synthetic" },
      })
    ).status(),
  ).toBe(403);
  await logout(page);
  const reviewer = admin();
  await signin(page, reviewer);
  const edit = await page.request.patch(gov + "policies/core.generate", {
    headers,
    data: {
      expected_version: 1,
      password: reviewer.password,
      enabled: false,
      max_count: 1,
    },
  });
  expect(edit.status()).toBe(200);
  expect(
    (
      await page.request.post("/api/v1/ai/generate", {
        headers,
        data: { text: "Synthetic" },
      })
    ).status(),
  ).toBe(403);
});

if (process.env.AEGIS_TEST_PLAYGROUND === "1") {
  const openLab = async (page: Page) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    await signin(page, admin());
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Recovery Playground" })
      .click();
    await expect(page.locator(".guide")).toContainText("1 minimum action");
  };
  const scenario = (page: Page, name: string) =>
    page.getByLabel("Scenario", { exact: true }).selectOption(name);
  async function shot(page: Page, name: string) {
    if (process.env.AEGIS_TEST_SCREENSHOTS !== "1") return;
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(340);
    await page.screenshot({
      path: "test-results/playground/" + name + ".png",
      fullPage: true,
      animations: "disabled",
    });
  }
  if (liveAI) {
    test("playground real proposal", async ({ page }) => {
      test.setTimeout(150000);
      await openLab(page);
      const response = page.waitForResponse("**/ai/recovery", {
        timeout: 120000,
      });
      await button(page, "Ask local AI").click();
      const raw = await response;
      expect(raw.status()).toBe(200);
      const data = await raw.json();
      console.log(
        "Measured synthetic live proposal",
        data.answer.model,
        data.answer.elapsed_ms,
        data.structure,
        data.answer.reason,
      );
      await page.getByText(/Original response ·/).click();
      await expect(page.locator(".compare code")).toHaveText(
        data.answer.output,
      );
      await expect(page.locator(".compare")).toContainText("Live · qwen2.5:7b");
      if (data.structure === "valid")
        await expect(button(page, "Preview AI outcome")).toBeVisible();
      else
        await expect(page.locator(".compare")).toContainText(
          "No actions accepted",
        );
      await shot(page, "live");
    });
  } else {
    test("playground board, playback, replan and offline provider", async ({
      page,
    }) => {
      await openLab(page);
      const tile = (i: number) => page.locator('[data-slot="' + i + '"]');
      const guide = page.locator(".guide");
      await shot(page, "desktop");
      await tile(1).dragTo(tile(3));
      await expect(guide).toContainText("2 minimum actions");
      await button(page, "Preview next").click();
      await expect(page.getByRole("dialog")).toContainText(
        "Isolated simulation",
      );
      await button(page, "Close preview").click();
      await button(page, "Apply next").click();
      await expect(guide).toContainText("1 minimum action");
      await button(page, "Play recovery").click();
      await expect(guide).toContainText("Target verified");
      await scenario(page, "Mid-recovery mistake");
      await expect(guide).toContainText("3 minimum actions");
      await button(page, "Play recovery").click();
      await expect(guide).toContainText("2 minimum actions");
      const metrics = await page.evaluate(async () => {
        const start = performance.now();
        const version = document.querySelector(".version")!.textContent;
        const waitFrame = () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          );
        const button = Array.from(
          document.querySelectorAll<HTMLButtonElement>(".lab button"),
        ).find((b) => b.textContent === "Add swap")!;
        button.click();
        while (
          document.querySelector(".version")!.textContent === version &&
          performance.now() - start < 2000
        )
          await waitFrame();
        await waitFrame();
        const rendered = performance.now();
        while (
          !document.querySelector(".guide .outcome") &&
          performance.now() - start < 3000
        )
          await waitFrame();
        const entry = performance
          .getEntriesByType("resource")
          .filter((e) => e.name.endsWith("/recovery/plan"))
          .at(-1)!;
        return {
          editToFrame: rendered - start,
          planRoundTrip: entry.duration,
          editToGuidance: performance.now() - start,
        };
      });
      console.log("Synthetic replan ms", metrics);
      expect(metrics.editToGuidance).toBeLessThan(3000);
      await expect(guide).toContainText("Previous plan outdated");
      await expect(button(page, "Play recovery")).toBeEnabled();
      await shot(page, "replanning");
      await button(page, "Play recovery").click();
      await button(page, "Pause").click();
      await button(page, "Play recovery").click();
      await button(page, "Stop").click();
      await button(page, "Ask local AI").click();
      await expect(page.locator(".compare")).toContainText(
        "Local AI unavailable",
      );
      await button(page, "Play recovery").click();
      await expect(guide).toContainText("Target verified");
    });
    test("playground historical rejection and isolated counterfactual", async ({
      page,
    }) => {
      await openLab(page);
      await scenario(page, "Experiment G replay");
      await button(page, "Replay Experiment G").click();
      const comparison = page.locator(".compare");
      await expect(comparison).toContainText("Historical replay");
      await expect(comparison).toContainText("GOAL NOT REACHED");
      await expect(comparison).toContainText("Flip slot 2");
      await shot(page, "comparison");
      await button(page, "Preview AI outcome").click();
      await expect(page.getByRole("dialog")).toContainText("3 remaining");
      await page.keyboard.press("Escape");
      await expect(page.locator(".guide")).toContainText("1 minimum action");
      await button(page, "Apply next").click();
      await expect(page.locator(".guide")).toContainText("Target verified");
    });
    test("playground procedural editor and interrupted batch", async ({
      page,
    }) => {
      await openLab(page);
      const guide = page.locator(".guide");
      await button(page, "Procedural Recovery").click();
      await expect(guide).toContainText("Activate environment is missing");
      await shot(page, "procedure");
      await button(page, "Apply next").click();
      await expect(guide).toContainText("Target verified");
      await button(page, "Remove Virtual environment").click();
      await expect(guide).toContainText("Virtual environment is missing");
      await button(page, "Restore procedure").click();
      await button(page, "Duplicate Project folder").click();
      await expect(guide).toContainText("occurs more than once");
      await button(page, "Workflow Recovery").click();
      await scenario(page, "Fresh batch");
      await button(page, "Start processing").click();
      await expect(guide).toContainText("1 of 10 correct");
      await button(page, "Interrupt next").click();
      await expect(guide).toContainText("Review required");
      await expect(page.locator(".process")).toContainText(
        "1 verified operation preserved",
      );
      await shot(page, "workflow");
      await page.getByLabel("Evidence for Doc_02").selectOption("match");
      await expect(guide).toContainText("Verify Doc 02");
      await button(page, "Apply next").click();
      await expect(guide).toContainText("2 of 10 correct");
      await page.getByLabel("Evidence for Doc_03").selectOption("conflict");
      await expect(guide).toContainText("Review required");
      await page.getByLabel("Evidence for Doc_03").selectOption("absent");
      await expect(guide).toContainText("8 minimum actions");
    });
    test("playground responsive presentation and keyboard", async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openLab(page);
      const tile = page.locator('[data-slot="2"]');
      await tile.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await expect(page.locator(".guide")).toContainText("Target verified");
      await button(page, "Undo").click();
      await expect(page.locator(".guide")).toContainText("1 minimum action");
      await button(page, "Present").click();
      await shot(page, "presentation");
      await button(page, "Exit presentation").click();
      await button(page, "Switch to light theme").click();
      await shot(page, "light");
      await button(page, "Switch to dark theme").click();
      for (const width of [1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(tile).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        if (width === 390 || width === 768)
          await shot(page, width === 390 ? "mobile" : "tablet");
      }
    });
    test("playground limits, vacancies and evidence", async ({ page }) => {
      await openLab(page);
      const guide = page.locator(".guide");
      const size = page.getByLabel("Environment size");
      await size.selectOption("16");
      await expect(page.locator(".tile[data-slot]")).toHaveCount(16);
      await scenario(page, "Unknown observation");
      await expect(guide).toContainText("Observation unavailable");
      await expect(guide).not.toContainText("is missing");
      await scenario(page, "Missing component");
      await expect(guide).toContainText("B is missing");
      await scenario(page, "Locked arrangement");
      await expect(guide).toContainText("Review required");
      await scenario(page, "Search budget");
      await expect(guide).toContainText("Search budget reached");
      await scenario(page, "Explicit vacancy");
      await button(page, "Apply next").click();
      await expect(guide).toContainText("7 of 7 correct");
      await scenario(page, "Incorrect orientation");
      await expect(guide).toContainText("Flip slot 2");
      await button(page, "Technical").click();
      await button(page, "Adapter policy preview off").click();
      await expect(guide).toContainText("Review required");
      await expect(button(page, "Apply next")).toBeDisabled();
    });
    test("playground valid alternate schedule, completed prefix and batch limits", async ({
      page,
    }) => {
      await openLab(page);
      const guide = page.locator(".guide");
      await button(page, "Procedural Recovery").click();
      await button(page, "Apply next").click();
      await expect(guide).toContainText("Target verified");
      await button(page, "Restore procedure").click();
      await expect(guide).toContainText("Target verified");
      await button(page, "Record notes · Optional").click();
      await button(page, "Move up Record notes").click();
      await expect(guide).toContainText("6 of 6 correct");
      await button(page, "Complete Project folder").click();
      await button(page, "Move down Activate environment").click();
      await expect(guide).toContainText(
        "Complete “Activate environment” before “Install dependencies”",
      );
      await button(page, "Apply next").click();
      await expect(guide).toContainText("Target verified");
      await expect(page.locator(".process")).toContainText(
        "Project folder · Completed",
      );
      await button(page, "Workflow Recovery").click();
      await page.getByLabel("Environment size").selectOption("32");
      await scenario(page, "Fresh batch");
      await expect(guide).toContainText("32 minimum actions");
      await expect(page.locator(".process")).toContainText("can overlap");
      await button(page, "Next rows").click();
      await expect(page.getByLabel("Evidence for Doc_06")).toBeVisible();
      await expect(page.getByLabel("Evidence for Doc_01")).toHaveCount(0);
      await button(page, "Previous rows").click();
      await page.getByLabel("Evidence for Doc_01").selectOption("failed");
      await expect(guide).toContainText("Review required");
      await scenario(page, "Completed batch");
      await expect(guide).toContainText("32 of 32 correct");
    });
    test("playground controlled valid, costly and malformed proposals", async ({
      page,
    }) => {
      await openLab(page);
      const comparison = page.locator(".compare");
      let count = 1;
      await page.route("**/ai/recovery", (route) =>
        route.fulfill({
          json: {
            answer: {
              model: "qwen2.5:7b",
              reason: "stop",
              elapsed_ms: 10,
              output: count
                ? JSON.stringify(Array(count).fill("swap 2 4"))
                : "invalid",
            },
            structure: count ? "valid" : "invalid",
            proposal: count
              ? Array(count).fill({ type: "SWAP", a: 2, b: 4 })
              : null,
          },
        }),
      );
      await button(page, "Ask local AI").click();
      await expect(comparison).toContainText("Verified AI proposal");
      count = 3;
      await button(page, "Ask local AI").click();
      await expect(comparison).toContainText("VALID BUT SUBOPTIMAL");
      await expect(comparison).toContainText("Deterministic recovery");
      count = 0;
      await button(page, "Ask local AI").click();
      await expect(comparison).toContainText("No actions accepted");
      await expect(button(page, "Apply next")).toBeEnabled();
    });
    test("playground discards an in-flight simulated action after an edit", async ({
      page,
    }) => {
      await openLab(page);
      let unblock!: () => void;
      let ready!: () => void;
      const hold = new Promise<void>((resolve) => {
        unblock = resolve;
      });
      const intercepted = new Promise<void>((resolve) => {
        ready = resolve;
      });
      await page.route("**/recovery/simulate", async (route) => {
        const response = await route.fetch();
        ready();
        await hold;
        await route.fulfill({ response });
      });
      await button(page, "Apply next").click();
      await intercepted;
      await button(page, "Add swap").click();
      unblock();
      await expect(page.locator(".guide")).toContainText("2 minimum actions");
      await expect(page.locator(".version")).toHaveText("State v2");
      await expect(page.locator('.tile[data-slot="1"]')).toHaveAccessibleName(
        /Slot 1\s*, D/,
      );
    });
    test("playground denies restricted account", async ({ page }) => {
      const user = person();
      await signup(page, user);
      await signin(page, user);
      await page.goto("/recovery");
      await expect(page.getByText(/Access requires an operator/)).toBeVisible();
      const state = {
        task_id: "demo",
        state_id: "a",
        version: 1,
        kind: "board",
        expected: [{ id: "A" }],
        observed: [{ id: "A" }],
      };
      for (const path of ["recovery/plan", "ai/recovery"])
        expect(
          (
            await page.request.post("/api/v1/" + path, {
              headers,
              data: { state },
            })
          ).status(),
        ).toBe(403);
    });
  }
}

import { uiSuite } from "./ui";
if (process.env.AEGIS_UI_GATE) uiSuite(() => admin(), signin);
import { visionSuite } from "./vision";
if (process.env.AEGIS_UI_GATE === "test-semantic-registration") {
  test("test-semantic-registration restricted account", async ({ page }) => {
    const user = person();
    await signup(page, user);
    await signin(page, user);
    await page.goto("/rewind");
    await button(page, "Object tracking").click();
    await expect(button(page, "Start demo")).toBeVisible();
    await expect(button(page, "Start object demo")).toHaveCount(0);
    expect(
      (await page.request.get("/api/v1/ai/vision/objects/0")).status(),
    ).toBe(403);
  });
}
if (process.env.AEGIS_UI_GATE) visionSuite(() => admin(), signin);
