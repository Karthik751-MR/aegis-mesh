import process from "node:process";
/* global console, document, performance */
import { chromium } from "@playwright/test";
import { createServer } from "vite";
const server = await createServer({ server: { port: 5195 } });
await server.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-device-for-media-stream", "--enable-precise-memory-info"],
});
try {
  const page = await browser.newPage();
  page.on("console", (m) => {
    if (m.text().startsWith("VISION")) console.log(m.text());
  });
  page.on("pageerror", (e) => console.log(e.message.slice(0, 200)));
  await page.goto("http://127.0.0.1:5195/tools/vision.html");
  await page.evaluate(async (enhance) => {
    const { ObservationGuard } = await import("/src/rewind/quality.ts");
    const { MarkerDetector } = await import("/src/rewind/detector.ts");
    const { drawScene, changes } = await import("/src/rewind/scene.ts");
    const { SpatialTracker, remember, compare, angleDiff, distance, objects } =
      await import("/src/rewind/spatial.ts");
    const { percentile } = await import("/src/rewind/frames.ts");
    const detector = new MarkerDetector(),
      canvas = document.createElement("canvas"),
      c = canvas.getContext("2d", { willReadFrequently: true });
    for (const width of [640, 1280]) {
      const height = width === 640 ? 480 : 720;
      canvas.width = width;
      canvas.height = height;
      const guard = enhance ? new ObservationGuard() : null;
      const read = () => {
        const image = c.getImageData(0, 0, width, height);
        guard?.inspect(image);
        return detector.detect(image);
      };
      drawScene(canvas, 6, "Original");
      const base = new SpatialTracker();
      let ref;
      for (let i = 0; i < 4; i++)
        ref = remember(
          base.update((await read()).hits, width, height, i, performance.now()),
          1,
        );
      if (!ref) throw Error("Reference failed");
      for (const change of [...changes, 12, 16]) {
        const count = typeof change === "number" ? change : 6;
        drawScene(
          canvas,
          count,
          typeof change === "number" ? "Original" : change,
        );
        // Independent expected centers in nominal 640 x 480 fixture coordinates.
        let truth = [];
        const xs = count === 6 ? [200, 320, 440] : [140, 260, 380, 500];
        const ys =
          count === 6
            ? [198, 282]
            : count === 12
              ? [156, 240, 324]
              : [114, 198, 282, 366];
        if (!["Empty", "Negative"].includes(change)) {
          for (const y of ys)
            for (const x of xs) truth.push({ id: truth.length, x, y, a: 0 });
          if (change === "Exchange") [truth[0].x, truth[1].x] = [320, 200];
          if (change === "Move" || change === "Move and rotate")
            truth[0].x = 238;
          if (change === "Move and rotate")
            truth[0].a =
              (Math.atan2(0.5 / 392, Math.sqrt(0.75) / 536) * 180) / Math.PI;
          if (change === "Rotate") truth[0].a = 90;
          if (change === "Hide") truth.shift();
          if (["Duplicate", "Unknown"].includes(change))
            truth.push({
              id: change === "Duplicate" ? 0 : 35,
              x: 54,
              y: 238,
              a: 0,
            });
        }
        const times = [],
          tracker = new SpatialTracker(),
          start = performance.now();
        let s,
          stable = null;
        for (let i = 0; i < 12; i++) {
          const t = performance.now();
          const result = await read();
          s = tracker.update(result.hits, width, height, i, t);
          times.push(performance.now() - t);
          if (
            stable === null &&
            truth.length &&
            objects(s).filter((o) => o.state === "Stable").length ===
              truth.length
          )
            stable = performance.now() - start;
        }
        const elapsed = performance.now() - start;
        const actual = objects(s);
        let matched = 0,
          tp = 0,
          err = 0,
          ang = 0,
          reprojection = 0;
        const pool = [...actual];
        for (const target of truth) {
          let { x, y, a } = target;
          if (change === "Camera shift") {
            x += 22;
            y -= 14;
          }
          if (change === "Perspective") {
            const f = 1 + (0.25 * y) / 480;
            x = 320 + (x - 320) / f;
            y = y / f;
          }
          const pixel = { x: (x * width) / 640, y: (y * height) / 480 };
          const best = pool.sort(
            (a, b) => distance(a.center, pixel) - distance(b.center, pixel),
          )[0];
          if (!best || distance(best.center, pixel) > width * 0.025) continue;
          pool.splice(pool.indexOf(best), 1);
          matched++;
          if (best.id !== target.id) continue;
          tp++;
          err += distance(best.center, pixel);
          if (s.plane) {
            const [left, right] = best.corners.map(({ x, y }) =>
              s.plane.forward({ x: x / width, y: y / height }),
            );
            ang += angleDiff(
              (Math.atan2(right.y - left.y, right.x - left.x) * 180) / Math.PI,
              a,
            );
          }
          if (s.plane)
            reprojection += distance(s.plane.forward(best.image), {
              x: (target.x - 52) / 536,
              y: (target.y - 44) / 392,
            });
        }
        const results = compare(s, ref);
        let correct = 0,
          abstain = 0,
          graded = 0;
        if (count === 6)
          for (const id of new Set([
            ...ref.objects.map((o) => o.id),
            ...truth.map((o) => o.id),
            ...results.map((o) => o.id),
          ])) {
            const status =
              results.find((r) => r.id === id)?.status ?? "No result";
            graded++;
            let expected = "Correct position";
            if (["Missing anchor", "Empty", "Negative"].includes(change))
              expected = "Calibration unavailable";
            else if (change === "Exchange" && id < 2) expected = "Displaced";
            else if (id === 0)
              expected =
                {
                  Move: "Displaced",
                  "Move and rotate": "Displaced and rotated",
                  Rotate: "Incorrect orientation",
                  Hide: "Missing or unconfirmed",
                  Duplicate: "Duplicate identity",
                  Occlude: "Missing or unconfirmed",
                }[change] ?? expected;
            if (id === 35) expected = "Unexpected marker";
            if (status === expected) correct++;
            if (
              [
                "Uncertain",
                "No result",
                "Calibration unavailable",
                "Missing or unconfirmed",
                "Duplicate identity",
              ].includes(status)
            )
              abstain++;
          }
        const n = truth.length,
          m = actual.length;
        const metrics = {
          width,
          change,
          n,
          m,
          tp,
          fp: m - tp,
          fn: n - tp,
          precision: m ? tp / m : null,
          recall: n ? tp / n : null,
          f1: n + m ? (2 * tp) / (n + m) : null,
          matched,
          identity: matched ? tp / matched : null,
          center: tp ? err / tp : null,
          degrees: tp && s.plane ? ang / tp : null,
          reprojection: tp && s.plane ? reprojection / tp : null,
          stable,
          correct,
          graded,
          abstain,
          rejected: actual.filter((o) => o.state !== "Stable").length,
          median: percentile(times, 0.5),
          p95: percentile(times, 0.95),
          fps: 12000 / elapsed,
        };
        console.log("VISION " + JSON.stringify(metrics));
        if (["Original", 12, 16].includes(change) && tp !== n)
          throw Error("Clean scene failed");
      }
    }
    detector.close();
  }, process.argv.includes("--contrast"));
} finally {
  await browser.close();
  await server.close();
}
