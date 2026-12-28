import { summary, detail } from "../src/benchmark.fixture";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
type Person = { email: string; password: string };
export const sizes = [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [1366, 635],
];
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function setup(p: Page, resize = true) {
  await p.emulateMedia({ reducedMotion: "reduce" });
  if (resize) await p.setViewportSize({ width: 1440, height: 900 });
  await p.route("**/ai/vision/status", (r) =>
    r.fulfill({ status: 503, json: { code: "runtime_offline" } }),
  );
  const models = ["qwen2.5:0.5b", "qwen2.5:7b"].map((name, i) => ({
    name,
    digest: (i ? "b" : "a").repeat(64),
    size_bytes: i ? 4683087332 : 397821319,
    loaded: i === 0,
    parameters: i ? "7.6B" : "494M",
    quantization: "Q4_K_M",
    capabilities: ["text", "structured_json"],
  }));
  await p.route("**/api/v1/ai/status", (r) =>
    r.fulfill({
      json: {
        provider: "ollama",
        version: "test",
        checked_at: "2026-12-22T09:00:00Z",
        input_limit: 512,
        output_limit: 96,
        context: 2048,
        models,
      },
    }),
  );
  await p.route("**/api/v1/ai/runs", (r) => r.fulfill({ json: [] }));
  await p.route("**/api/v1/ai/diagnostics", (r) =>
    r.fulfill({
      json: {
        model: models[0].name,
        residency: "CPU",
        model_vram_bytes: null,
        hardware: {
          gpu: null,
          driver: null,
          free_mib: null,
          total_mib: null,
          used_mib: null,
          gpu_percent: null,
          cpu_percent: null,
          ram_available_mib: null,
        },
      },
    }),
  );
}
async function open(p: Page, path: string) {
  await p.goto("/" + path);
  await expect(p.locator("main h1")).toBeVisible();
  await expect(p.locator(".online")).toBeVisible();
  if (path === "recovery") await expect(p.locator(".outcome")).toBeVisible();
  if (path === "governance")
    await expect(p.getByText(/You have no requests/)).toBeVisible();
  if (path === "models")
    await expect(p.getByText("No development runs yet.")).toBeVisible();
  if (path === "dashboard")
    await expect(p.getByText("2 approved models")).toBeVisible();
  if (!path) await expect(p.locator(".badge")).toHaveCount(4);
  await p.evaluate(() => document.fonts.ready);
}
async function replay(p: Page) {
  await p
    .getByLabel("Scenario", { exact: true })
    .selectOption("Experiment G replay");
  await button(p, "Replay Experiment G").click();
  await expect(button(p, "Preview AI outcome")).toBeVisible();
}
async function scan(p: Page, label: string) {
  const result = await new AxeBuilder({ page: p })
    .withTags([
      "wcag2a",
      "wcag2aa",
      "wcag21a",
      "wcag21aa",
      "wcag22aa",
      "best-practice",
    ])
    .analyze();
  const violations = result.violations.map((v) => [
    v.id,
    v.nodes.length,
    v.nodes[0].target.join(" "),
    v.nodes[0].failureSummary,
  ]);
  console.log("scan", label, JSON.stringify(violations));
  expect.soft(violations, label).toEqual([]);
}
async function contrast(p: Page) {
  const pairs = await p
    .locator(
      "aside a.active,aside a.active svg,.badge,.glyph svg,.tile,.state-label,.slot-number,.gov-status,.gov-tabs [aria-pressed=true]",
    )
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const rgb = (value: string) => value.match(/[\d.]+/g)!.map(Number);
        function luminance(values: number[]) {
          return values.slice(0, 3).reduce((sum, v, i) => {
            const n = v / 255;
            return (
              sum +
              [0.2126, 0.7152, 0.0722][i] *
                (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
            );
          }, 0);
        }
        const style = getComputedStyle(node);
        const fg = rgb(node.tagName === "svg" ? style.stroke : style.color);
        let bg = [255, 255, 255];
        const ancestors: Element[] = [];
        for (let el: Element | null = node; el; el = el.parentElement)
          ancestors.unshift(el);
        for (const a of ancestors) {
          const css = getComputedStyle(a);
          if (css.opacity !== "1" || css.visibility !== "visible")
            throw Error("Unexpected hidden content");
          const [r, g, b, alpha = 1] = rgb(css.backgroundColor);
          bg = bg.map((c, i) => c * (1 - alpha) + [r, g, b][i] * alpha);
        }
        const x = luminance(
            fg.map((c, i) => c * (fg[3] ?? 1) + bg[i] * (1 - (fg[3] ?? 1))),
          ),
          y = luminance(bg);
        return {
          name: node.getAttribute("class"),
          ratio: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05),
          min: node.tagName === "svg" ? 3 : 4.5,
        };
      }),
    );
  expect(pairs.length).toBeGreaterThan(0);
  console.log(
    "contrast",
    p.url().split("/").at(-1),
    Math.min(...pairs.map((v) => v.ratio)),
  );
  for (const pair of pairs)
    expect.soft(pair.ratio, String(pair.name)).toBeGreaterThanOrEqual(pair.min);
}
export function uiSuite(
  admin: () => Person,
  signin: (p: Page, u: Person) => Promise<void>,
) {
  test.use({ locale: "en-US", timezoneId: "UTC" });
  test.setTimeout(240000);
  test("test-visual stable workspace", async ({ page: p }) => {
    await setup(p);
    await signin(p, admin());
    async function shot(name: string) {
      await p.evaluate(async () => {
        await document.fonts.ready;
        window.scrollTo(0, 0);
      });
      await expect.soft(p).toHaveScreenshot(name + ".png", {
        fullPage: true,
        animations: "disabled",
        caret: "hide",
        threshold: 0.1,
        maxDiffPixels: 60,
      });
    }
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const path of [
        "",
        "dashboard",
        "rewind",
        "recovery",
        "governance",
        "models",
      ]) {
        await open(p, path);
        if (path === "models") {
          await p.getByText(/Vision readiness/).click();
          await p.getByLabel("Development example").selectOption("20");
          await expect(
            p.getByText("Identify the desk items from left to right."),
          ).toBeVisible();
          await expect(p.getByText(/2b-instruct-q4_K_M/)).toBeVisible();
        }
        await shot((path || "overview") + "-" + theme);
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1") {
          await p.setViewportSize({ width: 1920, height: 1080 });
          await p.screenshot({
            path:
              "../.aegis/ui/after/" +
              (path || "overview") +
              "-" +
              theme +
              ".png",
            fullPage: true,
          });
          await p.setViewportSize({ width: 1440, height: 900 });
        }
        if (path === "rewind") {
          await button(p, "Object tracking").click();
          await button(p, "Start demo").click();
          await expect(p.getByText(/6 sightings · 6 stable/)).toBeVisible();
          await button(p, "Remember arrangement").click();
          await p.getByLabel("Demo change").selectOption("Move");
          await expect(
            p.getByText("#0 · Displaced", { exact: true }),
          ).toBeVisible();
          await p.addStyleTag({
            content: ".rw-readout span:nth-child(2) {visibility:hidden}",
          });
          await p.locator(".registration summary").click();
          await button(p, "Use demo names").click();
          await expect(
            p.getByText("Calculator — Displaced (#0)", { exact: true }),
          ).toBeVisible();
          await p.evaluate(
            () =>
              document.activeElement instanceof HTMLElement &&
              document.activeElement.blur(),
          );
          await shot("markers-" + theme);
          await button(p, "Stop demo").click();
        }
        if (path === "recovery" && theme === "dark") {
          await button(p, "Present").click();
          await p.setViewportSize({ width: 1280, height: 720 });
          await shot("presentation");
          if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
            await p.screenshot({ path: "../.aegis/ui/after/present-dark.png" });
          if (await button(p, "Fullscreen").isVisible()) {
            await button(p, "Fullscreen").click();
            await button(p, "Exit fullscreen").click();
            await expect(button(p, "Fullscreen")).toBeVisible();
          }
          await button(p, "Exit presentation").click();
          await p.setViewportSize({ width: 1440, height: 900 });
          await replay(p);
          await shot("comparison");
          for (const [title, name] of [
            ["Procedural Recovery", "procedure"],
            ["Workflow Recovery", "workflow"],
          ]) {
            await button(p, title).click();
            await expect(p.locator(".outcome")).toBeVisible();
            await shot(name);
          }
        }
      }
    }
    await open(p, "rewind");
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("rewind-mobile");
    await open(p, "recovery");
    await p.setViewportSize({ width: 390, height: 844 });
    await shot("mobile-board");
    await p.getByLabel("Toggle navigation").click();
    await expect(p.getByRole("dialog")).toBeVisible();
    await expect.soft(p).toHaveScreenshot("mobile-navigation.png", {
      threshold: 0.1,
      maxDiffPixels: 35,
    });
  });
  test("test-accessibility browser zoom", async ({
    baseURL,
    playwright,
  }, info) => {
    for (const factor of [1, 1.25, 1.5, 2]) {
      const dir = info.outputPath("zoom-" + factor);
      await mkdir(join(dir, "Default"), { recursive: true });
      await writeFile(
        join(dir, "Default", "Preferences"),
        JSON.stringify({
          partition: {
            default_zoom_level: { x: Math.log(factor) / Math.log(1.2) },
          },
        }),
      );
      const ctx = await playwright.chromium.launchPersistentContext(dir, {
        baseURL,
        channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
        viewport: null,
        args: ["--window-size=1920,1080"],
      });
      try {
        const p = ctx.pages()[0];
        await setup(p, false);
        await signin(p, admin());
        for (const theme of ["dark", "light"]) {
          if (theme === "light")
            await p.getByLabel("Switch to light theme").click();
          for (const path of [
            "",
            "dashboard",
            "rewind",
            "models",
            "recovery",
          ]) {
            await open(p, path);
            if (path === "models") {
              await p.getByText(/Vision readiness/).click();
              await expect(p.getByAltText(/Exact model input/)).toBeVisible();
            }
            const metrics = await p.evaluate(() => [
              devicePixelRatio,
              innerWidth,
              document.documentElement.scrollWidth,
            ]);
            console.log("zoom", factor, theme, path, metrics);
            expect.soft(metrics[0]).toBeCloseTo(factor, 2);
            expect.soft(metrics[2]).toBeLessThanOrEqual(metrics[1]);
          }
          await button(p, "Apply next").click();
          await expect(p.locator(".outcome")).toContainText("Target verified");
        }
      } finally {
        await ctx.close();
        await rm(dir, { recursive: true, force: true });
      }
    }
  });
  test("test-accessibility benchmark and provider outage", async ({
    page: p,
  }) => {
    await setup(p);
    await signin(p, admin());
    await p.route("**/api/v1/ai/runs", (r) => r.fulfill({ json: [summary] }));
    await p.route("**/api/v1/ai/runs/" + summary.id, (r) =>
      r.fulfill({ json: detail }),
    );
    await p.goto("/models");
    await expect(
      p.getByRole("heading", { name: "Failure analysis" }),
    ).toBeVisible();
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      await scan(p, "benchmark " + theme);
      await p.getByLabel("Benchmark model").selectOption("qwen2.5:7b");
      await expect(button(p, "Run development benchmark")).toBeDisabled();
    }
    await p.route("**/api/v1/ai/status", (r) =>
      r.fulfill({ status: 503, json: { code: "runtime_offline" } }),
    );
    await button(p, "Check now").click();
    await expect(p.getByText(/Runtime offline/)).toBeVisible();
    await scan(p, "offline provider");
    await p.route("**/api/v1/health", (r) =>
      r.fulfill({ status: 503, json: {} }),
    );
    await p.goto("/");
    await expect(p.getByText("Backend offline")).toBeVisible();
    await scan(p, "offline backend");
  });
  test("test-accessibility routes and interactions", async ({ page: p }) => {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.name));
    await setup(p);
    for (const path of ["login", "register"]) {
      await open(p, path);
      await scan(p, path);
      await p.getByLabel("Switch to light theme").click();
      await scan(p, path + " light");
      await p.getByLabel("Switch to dark theme").click();
    }
    await signin(p, admin());
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const path of [
        "",
        "dashboard",
        "core",
        "ghost",
        "rewind",
        "echo",
        "history",
        "settings",
        "account",
        "security",
        "admin",
        "skills",
        "unauthorized",
        "unknown",
        "models",
        "governance",
        "recovery",
      ]) {
        await open(p, path);
        await scan(p, theme + "/" + path);
        if (!["core", "unauthorized", "unknown"].includes(path))
          await contrast(p);
        if (path === "rewind") {
          await button(p, "Start demo").click();
          await expect(
            p.getByText("Synthetic running", { exact: false }),
          ).toBeVisible();
          await scan(p, theme + " synthetic running");
          await button(p, "Stop demo").click();
          await button(p, "Camera").click();
          await button(p, "Start Camera").click();
          await expect(p.getByRole("checkbox")).toBeFocused();
          await scan(p, theme + " camera consent");
          await button(p, "Synthetic").click();
          await button(p, "Object tracking").click();
          await button(p, "Start demo").click();
          await expect(p.getByText(/6 sightings · 6 stable/)).toBeVisible();
          await p.getByText("Setup and measurements").click();
          await p.getByText("Combine visual disturbances").click();
          await p.locator(".registration summary").click();
          await button(p, "Use demo names").click();
          await scan(p, theme + " markers");
          await button(p, "Stop demo").click();
          await button(p, "Marker setup").click();
          await p.getByText(/Physical acceptance · manual checklist/).click();
          await scan(p, theme + " printing");
        }
        if (path === "governance") {
          for (const name of [
            "Simulator",
            "My requests",
            "Consents",
            "Approval inbox",
            "Policies",
            "Events",
          ]) {
            await button(p, name).click();
            if (name === "Policies")
              await p
                .getByText("Manage policy", { exact: true })
                .first()
                .click();
            await scan(p, name);
            if (name === "Policies") {
              await button(p, "Review changes").first().click();
              await expect(p.getByRole("dialog")).toBeVisible();
              await scan(p, "policy confirmation");
              await p.keyboard.press("Escape");
            }
          }
        }
        if (path === "models") {
          await p.getByText(/Vision readiness/).click();
          await expect(p.getByLabel("Development example")).toBeVisible();
          await expect(p.getByText(/Simulated response ·/)).toBeVisible();
          await scan(p, theme + " vision catalog");
          await p.getByLabel("Approved model").selectOption("qwen2.5:7b");
          await expect(button(p, "Run inference")).toBeDisabled();
          await scan(p, "switch");
        }
        if (path === "recovery") {
          await button(p, "Preview next").click();
          await expect(p.getByRole("dialog")).toBeVisible();
          await scan(p, "preview");
          await p.keyboard.press("Escape");
          await replay(p);
          await scan(p, "replay");
          await p.getByText(/Original response ·/).click();
          await p.getByText("Inspect selected plan").click();
          await p.getByText("Verification details").first().click();
          await scan(p, "expanded comparison");
          await button(p, "Technical").click();
          await scan(p, "technical report");
          await button(p, "Technical").click();
          for (const name of ["Procedural Recovery", "Workflow Recovery"]) {
            await button(p, name).click();
            await expect(p.locator(".outcome")).toBeVisible();
            await scan(p, name);
          }
        }
      }
    }
    expect(errors).toEqual([]);
  });
  test("test-accessibility responsive layout and keyboard", async ({
    page: p,
  }) => {
    await setup(p);
    await signin(p, admin());
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const path of [
        "",
        "dashboard",
        "rewind",
        "models",
        "governance",
        "recovery",
      ]) {
        await open(p, path);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height });
          await p.evaluate(
            () =>
              new Promise<void>((done) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => done()),
                ),
              ),
          );
          expect
            .soft(
              await p.evaluate(() => document.documentElement.scrollWidth),
              path + " " + width,
            )
            .toBeLessThanOrEqual(width);
        }
        if (path === "recovery") {
          await button(p, "Present").click();
          for (const [width, height] of [
            [1280, 720],
            [1366, 768],
            [1920, 1080],
          ]) {
            await p.setViewportSize({ width, height });
            for (const target of [
              button(p, "Apply next"),
              p.locator(".tile").last(),
            ])
              expect
                .soft(
                  await target.evaluate(
                    (e) => e.getBoundingClientRect().bottom,
                  ),
                  String(width),
                )
                .toBeLessThanOrEqual(height);
          }
          await button(p, "Exit presentation").click();
        }
      }
      await p.setViewportSize({ width: 390, height: 844 });
      const toggle = p.getByLabel("Toggle navigation");
      await toggle.focus();
      await p.keyboard.press("Enter");
      await expect(p.getByRole("dialog")).toBeVisible();
      await scan(p, "drawer");
      await p.keyboard.press("Escape");
      await expect(toggle).toBeFocused();
      await p.setViewportSize({ width: 1920, height: 1080 });
      await toggle.click();
      await expect(p.locator("aside")).toBeHidden();
      await toggle.click();
      await p.locator("aside a.active").focus();
      expect(
        await p
          .locator("aside a.active")
          .evaluate((e) => getComputedStyle(e).outlineStyle),
      ).not.toBe("none");
      await p.locator("aside a.active").hover();
      await contrast(p);
    }
  });
  for (const role of ["viewer", "operator"]) {
    test("test-accessibility " + role + " permissions", async ({ page: p }) => {
      await setup(p);
      const restricted: string[] = [];
      p.on("request", (r) => {
        if (/\/(admin\/events|ai\/(diagnostics|runs))$/.test(r.url()))
          restricted.push(r.url());
      });
      await signin(p, { ...admin(), email: role + "@example.org" });
      await expect(p.locator(".welcome h2")).toHaveText(
        role === "viewer"
          ? "Synthetic viewer"
          : "Long display name ".repeat(4).trim(),
      );
      await scan(p, role + " dashboard");
      await expect(p.locator("aside a[href='/admin']")).toHaveCount(0);
      await p.setViewportSize({ width: 360, height: 800 });
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
        360,
      );
      await p.goto("/models");
      await expect(p.getByText("Connected", { exact: true })).toBeVisible();
      await expect(button(p, "Run inference")).toHaveCount(
        role === "viewer" ? 0 : 1,
      );
      await scan(p, role + " models");
      await p.goto("/recovery");
      if (role === "viewer")
        await expect(p.getByText(/Access requires/)).toBeVisible();
      else await expect(p.locator(".outcome")).toBeVisible();
      await scan(p, role + " board");
      await open(p, "rewind");
      await button(p, "Camera").click();
      await expect(button(p, "Start Camera")).toBeEnabled({
        enabled: role === "operator",
      });
      await scan(p, role + " camera");
      await p.goto("/admin");
      await expect(
        p.getByRole("heading", { name: "Access denied" }),
      ).toBeVisible();
      expect(restricted).toEqual([]);
    });
  }
}
