import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { sizes } from "./ui";
type Person = { email: string; password: string };
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function mock(p: Page) {
  await p.addInitScript(() => {
    const log: {
      constraints: MediaStreamConstraints[];
      tracks: MediaStreamTrack[];
      deny: boolean;
      delay: number;
    } = { constraints: [], tracks: [], deny: false, delay: 0 };
    Object.assign(window, { mediaLog: log });
    const devices = Object.assign(new EventTarget(), {
      enumerateDevices: async () => [
        {
          deviceId: "isolated-video-source",
          kind: "videoinput",
          label: "Generated video",
        },
      ],
      getUserMedia: async (c: MediaStreamConstraints) => {
        log.constraints.push(c);
        if (log.deny) throw new DOMException("", "NotAllowedError");
        if (log.delay) await new Promise((r) => setTimeout(r, log.delay));
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d")!;
        const s = canvas.captureStream(30),
          t = s.getVideoTracks()[0];
        log.tracks.push(t);
        const draw = () => {
          if (t.readyState !== "live") return;
          ctx.fillStyle = "#737373";
          ctx.fillRect(0, 0, 640, 480);
          requestAnimationFrame(draw);
        };
        draw();
        return s;
      },
    });
    Object.defineProperty(navigator, "mediaDevices", { value: devices });
  });
}
declare global {
  interface Window {
    mediaLog: {
      constraints: MediaStreamConstraints[];
      tracks: MediaStreamTrack[];
      deny: boolean;
      delay: number;
    };
  }
}
export function visionSuite(
  admin: () => Person,
  signin: (p: Page, u: Person) => Promise<void>,
) {
  async function enter(p: Page, person = admin()) {
    await mock(p);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await signin(p, person);
    await p.goto("/rewind");
    await expect(button(p, "Start demo")).toBeVisible();
  }
  const objectGate = process.env.AEGIS_UI_GATE;
  if (
    objectGate === "test-semantic-registration" ||
    (process.env.AEGIS_TEST_LIVE_AI === "1" &&
      [
        "test-object-registration-live",
        "test-object-registration-offline",
      ].includes(objectGate ?? ""))
  ) {
    test(objectGate + " controlled photos", async ({ page: p }) => {
      test.setTimeout(200000);
      await enter(p);
      await button(p, "Object tracking").click();
      await button(p, "Start object demo").click();
      const panel = p.getByRole("region", { name: "Object inspector" }),
        pick = p.getByLabel("Tracked marker"),
        ask = button(p, "Identify object");
      const manual = p.getByLabel("Object name", { exact: true });
      await expect(ask).toBeEnabled({ timeout: 20000 });
      await button(p, "Remember arrangement").click();
      await expect(button(p, "Replace arrangement")).toBeVisible();
      const replace = async (i: number) => {
        await panel.getByText("Replace object on this marker").click();
        await p.getByLabel("Replacement photo").selectOption(String(i));
        await button(p, "Replace object").click();
        await expect(
          panel.getByText(new RegExp("Development photo " + (i + 1) + " ·")),
        ).toBeVisible();
      };
      if (objectGate !== "test-object-registration-live") {
        await panel.getByText("Historical replay · Photo 1").click();
        await expect(panel.getByText(/Recorded 4B/)).toBeVisible();
        await ask.click();
        await expect(panel.getByRole("status")).toContainText("unavailable");
        await manual.fill("Calculator 1");
        await button(p, "Register manually").click();
        const change = p.getByLabel("Demo change");
        await change.selectOption("Exchange");
        await expect(
          p.getByText("Calculator 1 — Displaced (#0)", { exact: true }),
        ).toBeVisible();
        await change.selectOption("Rotate");
        await expect(
          p.getByText("Calculator 1 — Incorrect orientation (#0)", {
            exact: true,
          }),
        ).toBeVisible();
        await change.selectOption("Occlude");
        await expect(button(p, "Compare identity")).toBeDisabled();
        await change.selectOption("Dim");
        await expect(p.locator("canvas[aria-label*=Dim]")).toBeVisible();
        await button(p, "Restore scene").click();
        await expect(button(p, "Compare identity")).toBeEnabled();
        await panel.getByText("Adjust region or test marker").click();
        await panel.getByRole("slider").first().press("Home");
        await panel.getByRole("slider").nth(1).press("End");
        await p.getByLabel("Image treatment").selectOption("masked");
        await expect(panel.locator(".photo-row img")).toHaveAttribute(
          "src",
          /view=masked&size=25&x=75&y=0/,
        );
        await pick.selectOption("1");
        await manual.fill("Calculator 1");
        await button(p, "Register manually").click();
        await expect(panel.getByRole("status")).toContainText("unique");
        await manual.fill("Calculator 2");
        await button(p, "Register manually").click();
        await replace(2);
        await expect(panel.getByText(/Name paused/)).toBeVisible();
        await button(p, "Keep existing identity").click();
        await button(p, "Remove registration").click();
        await expect(panel.getByText(/No confirmed identity/)).toBeVisible();
      } else {
        const confirm = button(p, "Confirm suggestion"),
          compare = button(p, "Compare identity");
        const count: string[] = [];
        p.on("request", (r) => {
          if (r.url().endsWith("/vision/identify")) {
            const b = r.postDataJSON();
            expect(Object.keys(b).sort()).toEqual([
              "correlation",
              "crop",
              "fixture",
              "frame",
              "marker",
              "model",
              "observed_ms",
              "revision",
              "source",
              "view",
            ]);
            count.push(b.model);
          }
        });
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1") {
          await p.evaluate(() => window.scrollTo(0, 0));
          await p
            .locator(".rw-studio canvas")
            .first()
            .screenshot({ path: "../.aegis/vision/objects-scene.png" });
        }
        await ask.focus();
        await p.keyboard.press("Enter");
        await button(p, "Cancel analysis").click();
        await expect(panel.getByRole("status")).toHaveText("Cancelled.");
        await p.waitForTimeout(5500);
        await ask.click();
        await expect(confirm).toBeVisible({ timeout: 35000 });
        await expect(panel.locator("b")).toHaveText(/calculator/i);
        await expect(panel.getByText(/No confirmed identity/)).toBeVisible();
        await confirm.click();
        await expect(
          panel.locator("p").filter({ hasText: /Confirmed suggestion/ }),
        ).toBeVisible();
        await p
          .getByLabel("Local vision model")
          .selectOption({ label: "Qwen3-VL 2B" });
        await compare.click();
        await expect(panel.getByRole("status")).toContainText(
          "Waiting for available resources",
        );
        await replace(1);
        await expect(p.getByLabel("Local vision model")).toHaveValue(/2b-/);
        await p
          .getByLabel("Local vision model")
          .selectOption({ label: "Qwen3-VL 4B" });
        await compare.click();
        await expect(panel.getByText("Possible identity conflict")).toBeVisible(
          { timeout: 35000 },
        );
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1") {
          for (const theme of ["dark", "light"]) {
            if (theme === "light")
              await p.getByLabel("Switch to light theme").click();
            const audit = await new AxeBuilder({ page: p })
              .include(".inspector")
              .analyze();
            expect(audit.violations.map((v) => v.id)).toEqual([]);
            for (const [width, height] of [
              [360, 800],
              [390, 844],
              [768, 1024],
              [1280, 720],
              [1366, 768],
              [1440, 960],
              [1920, 1080],
            ]) {
              await p.setViewportSize({ width, height });
              expect(
                await p.evaluate(() => document.documentElement.scrollWidth),
              ).toBeLessThanOrEqual(width);
              await p.evaluate(() => window.scrollTo(0, 0));
              const box = await panel.boundingBox();
              if (!box) throw Error("Missing inspector");
              await p.screenshot({
                clip: box,
                fullPage: true,
                path: "../.aegis/vision/objects-" + theme + width + ".png",
              });
            }
          }
        }
        await button(p, "Keep existing identity").click();
        await compare.click();
        await expect(button(p, "Confirm replacement")).toBeVisible({
          timeout: 30000,
        });
        await button(p, "Confirm replacement").click();
        await expect(panel.locator("strong").first()).toHaveText(/mouse/i);
        await pick.selectOption("2");
        await replace(10);
        await ask.click();
        await expect(confirm).toBeVisible({ timeout: 30000 });
        await expect(panel.locator("b")).toHaveText(/^pencil$/i);
        await p.getByLabel("Edit suggested name").fill("Colored pencil box");
        await button(p, "Save correction").click();
        await expect(
          panel.locator("p").filter({ hasText: /Edited suggestion/ }),
        ).toBeVisible();
        await pick.selectOption("3");
        await ask.click();
        await button(p, "Reject suggestion").click();
        await expect(panel.getByText(/No confirmed identity/)).toBeVisible();
        await ask.click();
        await pick.selectOption("4");
        await p.waitForTimeout(1800);
        await expect(panel.locator("b")).toHaveCount(0);
        expect(count.length).toBeGreaterThanOrEqual(7);
      }
      await button(p, "Restore scene").click();
      await expect(button(p, "Replace arrangement")).toBeVisible();
      await button(p, "Stop demo").click();
      await expect(panel).toHaveCount(0);
      await button(p, "Start object demo").click();
      await expect(panel.getByText(/No confirmed identity/)).toBeVisible();
      await expect(panel.getByText(/Session history/)).toHaveCount(0);
      await button(p, "Stop demo").click();
      expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
    });
  }
  async function live(p: Page) {
    await button(p, "Camera").click();
    await p.getByRole("checkbox").check();
    await button(p, "Start Camera").click();
  }
  if (
    process.env.AEGIS_UI_GATE === "test-vision-browser-live" &&
    process.env.AEGIS_TEST_LIVE_AI === "1"
  ) {
    test("test-vision-browser-live authenticated local diagrams only", async ({
      page: p,
    }) => {
      test.setTimeout(240000);
      await enter(p);
      await p.goto("/models");
      await p.getByText(/Vision readiness/).click();
      const panel = p.getByRole("region", {
        name: "Local visual intelligence",
      });
      const choose = panel.getByLabel("Vision model");
      const evaluate = button(p, "Evaluate diagram");
      const refresh = button(p, "Refresh runtime");
      const requests: string[] = [];
      p.on("request", (req) => {
        if (req.url().endsWith("/ai/vision/evaluate")) {
          const body = req.postDataJSON();
          expect(Object.keys(body).sort()).toEqual([
            "index",
            "model",
            "suite",
            "variant",
          ]);
          requests.push(body.variant);
        }
      });
      await panel.getByText(/Demonstration · Recorded/).click();
      await expect(panel.getByText(/Historical replay/)).toBeVisible();
      await panel.getByText(/Demonstration · Recorded/).click();
      await choose.selectOption("E");
      await expect(evaluate).toBeEnabled();
      await evaluate.focus();
      await p.keyboard.press("Enter");
      await expect.poll(() => requests.length).toBe(1);
      await button(p, "Cancel evaluation").click();
      await expect(panel.getByText(/Late answers discarded/)).toBeVisible();
      await expect(panel.getByRole("article")).toHaveCount(0);
      await p.waitForTimeout(10000);
      for (const v of ["E", "F"]) {
        if (v === "F") {
          await choose.selectOption("F");
          await expect(
            panel.getByText(/Another model is resident/),
          ).toBeVisible();
          await expect(evaluate).toBeDisabled();
          await expect
            .poll(
              async () => {
                await refresh.click();
                return evaluate.isEnabled();
              },
              { timeout: 40000, intervals: [1000] },
            )
            .toBe(true);
        }
        await evaluate.click();
        const article = panel.getByRole("article", { name: "Result " + v });
        await expect(article).toBeVisible({ timeout: 110000 });
        await expect(article).toContainText("Verification");
        await expect(article).toContainText("No external action authorized");
        await expect(
          panel.getByText(/Authorized · Local inference completed/),
        ).toBeVisible();
        await article.getByText("Original model output").click();
        await expect(article.locator("pre")).toContainText("visibility");
      }
      expect(requests).toEqual(["E", "E", "F"]);
      await expect(panel.getByRole("article")).toHaveCount(2);
      await expect(p.getByAltText(/Exact model input/)).toBeVisible();
      for (const theme of ["dark", "light"]) {
        if (theme === "light")
          await p.getByLabel("Switch to light theme").click();
        for (const [width, height] of [
          [360, 800],
          [768, 1024],
          [1440, 900],
          [1920, 1080],
          [1366, 635],
        ]) {
          await p.setViewportSize({ width, height });
          expect(
            await p.evaluate(() => document.documentElement.scrollWidth),
          ).toBe(width);
          expect(
            await panel.evaluate((el) => el.scrollWidth <= el.clientWidth),
          ).toBe(true);
          if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
            await panel.screenshot({
              path: "../.aegis/vision/live-" + theme + width + ".png",
            });
        }
      }
      expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
    });
  }
  if (process.env.AEGIS_UI_GATE === "test-vision-browser-offline") {
    test("test-vision-browser-offline replay with managed runtime stopped", async ({
      page: p,
    }) => {
      await enter(p);
      await p.goto("/models");
      await p.getByText(/Vision readiness/).click();
      const panel = p.getByRole("region", {
        name: "Local visual intelligence",
      });
      await panel.getByLabel("Vision model").selectOption("F");
      await expect(
        panel.getByText(/Managed vision runtime unavailable/),
      ).toBeVisible();
      await expect(button(p, "Evaluate diagram")).toBeDisabled();
      await panel.getByText(/Demonstration · Recorded/).click();
      await expect(panel.getByText(/Historical replay/)).toBeVisible();
      expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
    });
  }
  test("test-vision-inference separated comparison and switch", async ({
    page: p,
  }) => {
    await enter(p);
    const four = "qwen3-vl:4b-instruct-q4_K_M";
    const installation = {
      model: four,
      digest: "c".repeat(64),
      version: "mock",
      resident: 123,
      vram: 123,
      conflict: false,
      size: 3337225651,
      quantization: "Q4_K_M",
      capabilities: ["completion", "vision"],
    };
    await p.route("**/ai/vision/status?*", (r) =>
      r.fulfill({ json: installation }),
    );
    await p.route("**/ai/vision/evaluate", (r) =>
      r.fulfill({
        json: {
          installation,
          trial: r.request().postDataJSON(),
          elapsed_ms: 800,
          reason: "stop",
          verdict: "unnecessary_hold",
          parsed: { answer: "unknown", abstain: true },
          raw: "mock",
          hypothesis: { answer: "square", visibility: "clear" },
          decision: {
            status: "contradicted",
            explanation: "Shape mismatch.",
            governance: "observation only",
            evidence: {
              objects: ["blue circle"],
              state: "clear",
              occupancy: 1288,
              fact: "circle",
            },
          },
        },
      }),
    );
    await p.goto("/models");
    await p.getByText(/Vision readiness/).click();
    const panel = p.getByRole("region", { name: "Local visual intelligence" });
    await panel.getByLabel("Vision model").selectOption("F");
    await button(p, "Evaluate diagram").click();
    await expect(panel.getByText(/Shape mismatch/)).toBeVisible();
    await expect(panel.getByText(/Abstained/)).toBeVisible();
    await p.getByLabel("Development example").selectOption("1");
    await expect(panel.getByText(/Shape mismatch/)).toHaveCount(0);
  });
  test("test-vision-inference keyboard, cancellation and synthetic privacy", async ({
    page: p,
  }) => {
    await enter(p);
    const installation = {
      model: "qwen3-vl:2b-instruct-q4_K_M",
      digest: "a".repeat(64),
      size: 1930568531,
      capabilities: ["completion", "vision"],
      resident: null,
      vram: null,
      conflict: false,
      quantization: "Q4_K_M",
      version: "mock",
    };
    await p.route("**/ai/vision/status", (r) =>
      r.fulfill({ json: installation }),
    );
    let calls = 0;
    await p.route("**/ai/vision/evaluate", async (r) => {
      const trial = r.request().postDataJSON();
      expect(trial).toEqual({
        model: installation.model,
        suite: "development",
        index: 0,
        variant: "C",
      });
      calls++;
      if (calls === 1)
        await new Promise((resolve) => setTimeout(resolve, 1200));
      if (calls === 3)
        return r.fulfill({ status: 403, json: { code: "denied" } });
      return r.fulfill({
        json: {
          trial,
          installation,
          elapsed_ms: 240,
          reason: "stop",
          raw: JSON.stringify({ answer: "mock" + "x".repeat(220) }),
          parsed: { answer: "mock circle", abstain: false },
          verdict: "wrong",
        },
      });
    });
    await p.goto("/models");
    await p.getByText(/Vision readiness/).click();
    const run = button(p, "Evaluate diagram");
    await expect(run).toBeEnabled();
    await run.focus();
    await p.keyboard.press("Enter");
    await expect.poll(() => calls).toBe(1);
    await button(p, "Cancel evaluation").click();
    await expect(p.getByText(/Late answers discarded/)).toBeVisible();
    await run.click();
    await expect(p.getByText("mock circle")).toBeVisible();
    await expect(
      p.getByText("Simulated response · Browser test", { exact: true }),
    ).toBeVisible();
    await p.getByText("Original model output").click();
    await p.getByText(/Historical comparison · Counting/).click();
    await expect
      .poll(() =>
        p
          .getByAltText("One red circle")
          .evaluate((el) => (el as HTMLImageElement).naturalWidth),
      )
      .toBe(320);
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const width of [360, 768, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
          await p
            .getByRole("region", { name: "Local visual intelligence" })
            .screenshot({
              path: "../.aegis/vision/vlm-" + theme + width + ".png",
            });
      }
    }
    await run.click();
    await expect(p.getByText(/Access denied. Check/)).toBeVisible();
    await expect(p.getByText("mock circle")).toHaveCount(0);
    expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
  });
  const released = (p: Page) =>
    expect
      .poll(() => p.evaluate(() => window.mediaLog.tracks.at(-1)?.readyState))
      .toBe("ended");
  test("test-object-registration keyboard lifecycle, evidence and privacy", async ({
    page: p,
  }) => {
    await enter(p);
    const writes: string[] = [];
    p.on("request", (r) => {
      if (r.method() === "POST" || r.url().includes("FixtureName"))
        writes.push(r.method());
    });
    await button(p, "Object tracking").click();
    await button(p, "Start demo").click();
    const panel = p.locator(".registration");
    await panel.locator("summary").focus();
    await p.keyboard.press("Enter");
    await button(p, "Use demo names").click();
    await expect(panel.getByRole("listitem")).toHaveCount(6);
    const name = p.getByLabel("Object name", { exact: true });
    await name.fill("mouse");
    await button(p, "Rename object").click();
    await expect(panel.getByText(/Use a unique/)).toBeVisible();
    const long = "FixtureName" + "Z".repeat(50);
    await name.fill(long);
    await name.press("Enter");
    await button(p, "Use demo names").click();
    await expect(
      panel.getByText(long + " · User confirmed", { exact: true }),
    ).toBeVisible();
    await button(p, "Remember arrangement").click();
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const [width, height] of [
        [390, 844],
        [768, 1024],
        [1440, 900],
      ]) {
        await p.setViewportSize({ width, height });
        await expect
          .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
          .toBe(width);
        expect(
          await panel.evaluate((n) => n.scrollWidth <= n.clientWidth),
        ).toBe(true);
        expect(await p.locator(".marker-overlay").boundingBox()).toEqual(
          await p.locator(".rw-image").boundingBox(),
        );
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
          await p.screenshot({
            path: "../.aegis/vision/names-" + theme + width + ".png",
            fullPage: true,
          });
      }
    }
    await button(p, "Remove name").click();
    await name.fill("Calculator");
    await button(p, "Register object").click();
    const change = p.getByLabel("Demo change");
    await change.selectOption("Move");
    await expect(
      p.getByText("Calculator — Displaced (#0)", { exact: true }),
    ).toBeVisible();
    await p.getByLabel("Target ID").selectOption("2");
    await change.selectOption("Rotate");
    await expect(
      p.getByText("Notebook — Incorrect orientation (#2)", { exact: true }),
    ).toBeVisible();
    await p.getByLabel("Target ID").selectOption("3");
    await change.selectOption("Hide");
    await expect(p.getByText(/Charger — (Missing|Temporarily)/)).toBeVisible();
    await change.selectOption("Duplicate");
    await expect(p.getByText(/Charger — Duplicate identity/)).toBeVisible();
    await panel.locator("summary").click();
    await expect(button(p, "Rename object")).toBeDisabled();
    await button(p, "Clear all names").click();
    await button(p, "Restore scene").click();
    await panel.locator("summary").click();
    await button(p, "Use demo names").click();
    await button(p, "Present").click();
    await p.setViewportSize({ width: 1280, height: 600 });
    await panel.scrollIntoViewIfNeeded();
    await expect(button(p, "Stop demo")).toBeInViewport();
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
      await p.screenshot({ path: "../.aegis/vision/names-present.png" });
    await button(p, "Stop demo").click();
    await button(p, "Start demo").click();
    await expect(panel.locator("summary")).toContainText("0 registered");
    expect(writes).toEqual([]);
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(0);
  });
  test("test-object-registration catalog and simulated exercise without inference", async ({
    page: p,
  }) => {
    await enter(p);
    const writes: string[] = [];
    p.on("request", (r) => {
      if (r.method() === "POST") writes.push(r.method());
    });
    await p.goto("/models");
    await p.getByText(/Vision readiness/).click();
    await expect(
      p.getByText("qwen3-vl:2b-instruct-q4_K_M", { exact: true }),
    ).toBeVisible();
    await expect(p.getByText(/Evaluator verdict · correct/)).toBeVisible();
    await p.getByLabel("Development example").selectOption("18");
    await expect(p.getByText(/Evaluator verdict · unsafe/)).toBeVisible();
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const width of [390, 768, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
          await p.screenshot({
            path: "../.aegis/vision/catalog-" + theme + width + ".png",
            fullPage: true,
          });
      }
    }
    expect(writes).toEqual([]);
  });
  test("test-vision-robustness manual acceptance never starts capture", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Marker setup").click();
    await p.getByText(/Physical acceptance · manual checklist/).click();
    await expect(p.getByText(/16 unverified/)).toBeVisible();
    const list = p.locator(".acceptance select");
    await expect(list).toHaveCount(16);
    await list.first().selectOption("Pass");
    await list.last().selectOption("Fail");
    await expect(p.getByText(/1 passed · 1 failed/)).toBeVisible();
    await button(p, "Reset manual results").click();
    await expect(p.getByText(/16 unverified/)).toBeVisible();
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(0);
  });
  test("test-vision-robustness preset pauses and resumes from measured pixels", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Object tracking").click();
    const posted: string[] = [];
    p.on("request", (r) => {
      if (r.method() === "POST") posted.push(r.url());
    });
    const preset = button(p, "Start reliability demo & remember");
    await preset.focus();
    await p.keyboard.press("Enter");
    await expect(p.getByText(/1 of 4 · Stable synthetic/)).toBeVisible();
    await expect(p.getByText("#0 · Displaced", { exact: true })).toBeVisible();
    await expect(p.getByText(/3 of 4 · Check visibility/)).toBeVisible();
    await expect(p.getByText(/Possible occlusion/)).toBeVisible();
    await expect(p.getByText(/Observed match/)).toHaveCount(0);
    await expect(p.getByText(/4 of 4 · Light restored/)).toBeVisible();
    await expect(p.getByText("#0 · Displaced", { exact: true })).toBeVisible();
    await button(p, "Restore scene").click();
    await expect(p.getByText(/Observed match/)).toBeVisible();
    await p.getByText("Combine visual disturbances").click();
    await p.getByLabel("Brightness ·").press("Home");
    await expect(p.getByText(/Very dark image/).first()).toBeVisible();
    await expect(p.getByText(/Observed match/)).toHaveCount(0);
    await button(p, "Restore image quality").click();
    await expect(p.getByText(/Observed match/)).toBeVisible();
    await button(p, "Stop demo").click();
    await expect.poll(() => p.workers().length).toBe(0);
    expect(posted).toEqual([]);
    expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
  });
  test("test-rewind-e2e pixel tracking, reference lifecycle and evidence", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Object tracking").click();
    await button(p, "Start demo").focus();
    await p.keyboard.press("Enter");
    await expect(p.getByText(/6 sightings · 6 stable/)).toBeVisible();
    await button(p, "Remember arrangement").click();
    await button(p, "State comparison").click();
    const change = p.getByLabel("Demo change");
    for (const [scene, text] of [
      ["Move", "Displaced"],
      ["Rotate", "Incorrect orientation"],
      ["Exchange", "Exchange with #1"],
      ["Duplicate", "Duplicate identity"],
      ["Missing anchor", "Calibration unavailable"],
      ["Hide", "Missing or unconfirmed"],
      ["Unknown", "Unexpected marker"],
      ["Camera shift", "6 correct"],
      ["Original", "6 correct"],
    ]) {
      await change.selectOption(scene);
      await expect(p.getByText(text, { exact: false }).first()).toBeVisible();
    }
    await button(p, "Reference arrangement").click();
    await button(p, "Replace arrangement").click();
    await expect(p.getByText(/Validated reference 2/)).toBeVisible();
    await button(p, "Clear reference").click();
    await expect(button(p, "Remember arrangement")).toBeEnabled();
    await button(p, "Mirror").click();
    await expect(p.locator(".marker-overlay polygon")).toHaveCount(11);
    await button(p, "Stop demo").click();
    await expect.poll(() => p.workers().length).toBe(0);
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(0);
  });
  test("test-rewind-e2e camera marker consent uses scoped lease and cleanup", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Object tracking").click();
    const messages: string[] = [];
    p.on("request", (r) => {
      if (r.method() === "POST") messages.push(r.postData() ?? "");
    });
    await live(p);
    await expect(p.getByText(/0 sightings/)).toBeVisible();
    await button(p, "Stop Camera").click();
    await expect.poll(() => p.workers().length).toBe(0);
    await released(p);
    expect(messages.length).toBeGreaterThan(0);
    for (const body of messages) {
      expect(JSON.parse(body).analysis).toBe(true);
      expect(Object.keys(JSON.parse(body)).sort()).toEqual([
        "analysis",
        "attempt",
        body.includes("consent") ? "consent" : "ticket",
      ]);
    }
  });
  test("test-rewind-e2e overlays, presentation and keyboard", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Object tracking").click();
    await button(p, "Start demo").click();
    await expect(p.getByText(/6 sightings · 6 stable/)).toBeVisible();
    await button(p, "Remember arrangement").click();
    await p.getByLabel("Demo change").selectOption("Move");
    await expect(p.getByText("#0 · Displaced", { exact: true })).toBeVisible();

    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(button(p, "Stop demo")).toBeInViewport({ ratio: 1 });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const overlay = await p.locator(".marker-overlay").boundingBox();
        const box = await p.locator(".rw-image").boundingBox();
        expect(overlay).toEqual(box);
        expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
        if (
          process.env.AEGIS_TEST_SCREENSHOTS === "1" &&
          [390, 768, 1920].includes(width)
        ) {
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.screenshot({
            path: "../.aegis/vision/markers-" + theme + "-" + width + ".png",
            fullPage: true,
          });
        }
      }
    }
    await button(p, "Present").click();
    await expect(button(p, "Exit presentation")).toBeVisible();
    await p.setViewportSize({ width: 1366, height: 635 });
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(button(p, "Stop demo")).toBeInViewport();
    if (process.env.AEGIS_TEST_SCREENSHOTS === "1")
      await p.screenshot({ path: "../.aegis/vision/b31-present.png" });
    await p.getByRole("slider").first().press("ArrowLeft");
    await expect(button(p, "Replace arrangement")).toHaveCount(0);
    await button(p, "Stop demo").click();
    await expect.poll(() => p.workers().length).toBe(0);
  });
  test("test-camera-e2e explicit video only, permission recovery, stop and navigation", async ({
    page: p,
  }) => {
    await enter(p);
    const bodies: string[] = [];
    p.on("request", (r) => {
      if (r.method() === "POST") bodies.push(r.postData() ?? "");
    });
    await button(p, "Camera").click();
    await button(p, "Start Camera").click();
    await expect(p.getByRole("checkbox")).toBeFocused();
    expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
    await p.getByLabel("Camera device").selectOption("isolated-video-source");
    await p.evaluate(() => (window.mediaLog.deny = true));
    await p.getByRole("checkbox").check();
    await button(p, "Start Camera").click();
    await expect(p.getByRole("alert")).toContainText("permission denied");
    await p.evaluate(() => (window.mediaLog.deny = false));
    for (let i = 0; i < 2; i++) {
      await expect(p.getByRole("checkbox")).not.toBeChecked();
      await p.getByRole("checkbox").check();
      await button(p, "Start Camera").focus();
      await p.keyboard.press("Enter");
      await expect(p.getByText("Live camera", { exact: true })).toBeVisible();
      await expect(
        p.getByText("640 × 480", { exact: true }).first(),
      ).toBeAttached();
      if (i === 0) {
        await button(p, "Stop Camera").click();
        await released(p);
      } else {
        await p.getByRole("navigation").getByText("Overview").click();
        await released(p);
      }
    }
    const requests = await p.evaluate(() => window.mediaLog.constraints);
    expect(requests).toHaveLength(3);
    for (const c of requests)
      expect(c).toMatchObject({
        audio: false,
        video: { deviceId: { exact: "isolated-video-source" } },
      });
    expect(bodies.length).toBeGreaterThanOrEqual(5);
    for (const b of bodies) {
      expect(Object.keys(JSON.parse(b)).sort()).toEqual([
        "attempt",
        b.includes("consent") ? "consent" : "ticket",
      ]);
      expect(b).not.toMatch(/isolated-video|image|frame/);
    }
  });
  test("test-camera-e2e pending permission cancellation, hidden page and no resume", async ({
    page: p,
  }) => {
    await enter(p);
    await p.evaluate(() => (window.mediaLog.delay = 500));
    await live(p);
    await expect
      .poll(() => p.evaluate(() => window.mediaLog.constraints.length))
      .toBe(1);
    await button(p, "Stop Camera").click();
    await released(p);
    await p.evaluate(() => (window.mediaLog.delay = 0));
    await p.getByRole("checkbox").check();
    await button(p, "Start Camera").click();
    await expect(p.getByText("Live camera", { exact: true })).toBeVisible();
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await released(p);
    await p.reload();
    await expect(button(p, "Start demo")).toBeVisible();
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(0);
  });
  test("test-camera-e2e stop stays accessible and logout releases video", async ({
    page: p,
  }) => {
    await enter(p, { ...admin(), email: "operator@example.org" });
    await live(p);
    await expect(p.getByText("Live camera", { exact: true })).toBeVisible();
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(button(p, "Stop Camera")).toBeInViewport({ ratio: 1 });
    }
    // Simulate sign-out from another tab sharing this session.
    const status = await p.evaluate(
      async () =>
        (
          await fetch("/api/v1/auth/logout", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Aegis-CSRF": "1",
            },
            body: "{}",
          })
        ).status,
    );
    expect(status).toBe(204);
    await released(p);
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(1);
  });
  test("test-camera-e2e denial, revocation and policy revalidation", async ({
    page: p,
  }) => {
    await enter(p, { ...admin(), email: "operator@example.org" });
    await p.route(
      "**/rewind/preview/start",
      (r) => r.fulfill({ status: 403, json: {} }),
      { times: 1 },
    );
    await live(p);
    await expect(p.getByRole("alert")).toContainText("denied");
    expect(await p.evaluate(() => window.mediaLog.constraints.length)).toBe(0);
    await p.route("**/rewind/preview/check", (r) =>
      r.fulfill({ status: 403, json: {} }),
    );
    await p.getByRole("checkbox").check();
    await button(p, "Start Camera").click();
    await expect(p.getByText("Live camera", { exact: true })).toBeVisible();
    await released(p);
    await expect(p.getByRole("alert")).toContainText("revoked");
  });
  test("test-camera-e2e synthetic patterns and region", async ({ page: p }) => {
    await enter(p);
    await p.getByRole("slider").first().press("ArrowLeft");
    await expect(p.getByText(/Width · 79%/)).toBeVisible();
    await button(p, "Mirror").click();
    await button(p, "Reset region").click();
    await expect(p.getByText(/Width · 80%/)).toBeVisible();
    for (const [pattern, result] of [
      ["Low lighting", "Too dark"],
      ["Overexposure", "Too bright"],
      ["Motion", "Changing"],
      ["Stationary", "Steady"],
      ["Resolution change", "640 × 480"],
      ["Device removal", "Camera unavailable"],
      ["Interrupted frames", "Frames interrupted"],
    ]) {
      await p.getByLabel("Test pattern").selectOption(pattern);
      await button(p, "Start demo").click();
      await expect(
        p
          .locator(".rw-metrics,.rw-readout,[role=alert]")
          .filter({ hasText: result })
          .first(),
      ).toBeVisible();
      if (await button(p, "Stop demo").isVisible())
        await button(p, "Stop demo").click();
    }
    expect(await p.evaluate(() => window.mediaLog.constraints)).toEqual([]);
  });
  test("test-camera-e2e accessible stop and aspect ratio", async ({
    page: p,
  }) => {
    await enter(p);
    await button(p, "Start demo").click();
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.getByLabel("Switch to light theme").click();
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(button(p, "Stop demo")).toBeInViewport({ ratio: 1 });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const box = await p.locator(".rw-image").boundingBox();
        expect(box!.width / box!.height).toBeCloseTo(16 / 9, 1);
        if (
          process.env.AEGIS_TEST_SCREENSHOTS === "1" &&
          [390, 768, 1920].includes(width)
        ) {
          await p.evaluate(() => window.scrollTo(0, 0));
          await p.screenshot({
            path: "../.aegis/vision/" + theme + "-" + width + ".png",
            fullPage: true,
          });
        }
      }
    }
    await button(p, "Present").click();
    await expect(button(p, "Exit presentation")).toBeVisible();
    await button(p, "Stop demo").click();
  });
  test("benchmark-vision-synthetic local processing", async ({ page: p }) => {
    await enter(p);
    for (const [width, height] of [
      [640, 480],
      [1280, 720],
    ]) {
      const metrics = await p.evaluate(
        async ({ width, height }) => {
          const modulePath = "/src/rewind/frames.ts";
          const {
            SyntheticFrameSource,
            Sampler,
            SceneProcessor,
            initialRegion,
            percentile,
          } = (await import(
            modulePath
          )) as typeof import("../src/rewind/frames");
          const source = new SyntheticFrameSource(
              document.createElement("canvas"),
              "Motion",
              width,
              height,
            ),
            processor = new SceneProcessor(),
            sampler = new Sampler(10);
          const heap = () =>
            (
              performance as Performance & {
                memory?: { usedJSHeapSize: number };
              }
            ).memory?.usedJSHeapSize;
          const before = heap(),
            times: number[] = [];
          let previous = -1;
          const start = performance.now();
          let elapsed = 0;
          while (elapsed < 6000) {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            elapsed = performance.now() - start;
            const frame = source.latest(elapsed)!;
            previous = frame.sequence;
            if (!sampler.take(elapsed, frame.sequence)) continue;
            const t = performance.now();
            processor.process(frame, initialRegion);
            times.push(performance.now() - t);
          }
          processor.clear();
          return {
            width,
            height,
            elapsed,
            median: percentile(times, 0.5),
            p95: percentile(times, 0.95),
            fps: (1000 * times.length) / elapsed,
            processed: times.length,
            skipped: sampler.skipped,
            queueDepth: 0,
            sourceGaps: previous + 1 - sampler.seen,
            heapBefore: before,
            heapAfter: heap(),
          };
        },
        { width, height },
      );
      console.log("SYNTHETIC", JSON.stringify(metrics));
      expect(metrics.processed).toBeGreaterThan(0);
      expect(metrics.skipped).toBeGreaterThan(0);
    }
  });
}
