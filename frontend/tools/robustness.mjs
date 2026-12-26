import process from "node:process";
/* global console, document, performance */
import { chromium } from "@playwright/test";
import { createServer } from "vite";
const server = await createServer({ server: { port: 5196 } });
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
  await page.goto("http://127.0.0.1:5196/tools/vision.html");
  const mode = process.argv[2] ?? "development";
  if (mode === "adaptive")
    await page.route("**/markers/worker.js", async (route) => {
      const response = await route.fetch();
      const original = await response.text();
      const modified = original.replace(
        "detector = new cv.",
        "p.adaptiveThreshConstant=3; detector = new cv.",
      );
      if (modified === original) throw Error("Parameter probe failed");
      await route.fulfill({ response, body: modified });
    });
  await page.evaluate(async (mode) => {
    const { MarkerDetector } = await import("/src/rewind/detector.ts");
    const { drawScene } = await import("/src/rewind/scene.ts");
    const { SpatialTracker, remember, compare, angleDiff, distance, objects } =
      await import("/src/rewind/spatial.ts");
    const { cases, render, seeds } = await import("/tools/frozen.mjs");
    const detector = new MarkerDetector(),
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    const out = (row) => console.log("VISION " + JSON.stringify(row));
    const api =
      mode === "evaluation" || mode === "trial"
        ? await import("/src/rewind/quality.ts")
        : null;
    for (const width of [640, 1280]) {
      const height = width === 640 ? 480 : 720;
      canvas.width = width;
      canvas.height = height;
      const read = () => ctx.getImageData(0, 0, width, height);
      const cold = performance.now();
      drawScene(canvas, 6, "Original");
      const base = new SpatialTracker();
      let ref;
      for (let i = 0; i < 4; i++) {
        const result = await detector.detect(read());
        if (!i)
          out({ width, cold: performance.now() - cold, heap: result.heap });
        ref = remember(base.update(result.hits, width, height, i, i * 110), 1);
      }
      if (!ref) throw Error("No clean reference");
      function variant(key) {
        let image = read();
        if (key === "smooth" || key === "half") {
          const b = document.createElement("canvas");
          b.width = key === "half" ? width / 2 : width;
          b.height = key === "half" ? height / 2 : height;
          const c = b.getContext("2d");
          if (key === "smooth") c.filter = "blur(0.8px)";
          c.drawImage(canvas, 0, 0, b.width, b.height);
          image = c.getImageData(0, 0, b.width, b.height);
        }
        if (key === "stretch" || key === "gamma") {
          const data = image.data;
          let min = 255,
            max = 0;
          for (let i = 0; i < data.length; i += 4) {
            min = Math.min(min, data[i]);
            max = Math.max(max, data[i]);
          }
          if (max > min)
            for (let i = 0; i < data.length; i += 4)
              data[i] =
                data[i + 1] =
                data[i + 2] =
                  key === "gamma"
                    ? 255 * (data[i] / 255) ** 3
                    : ((data[i] - min) * 255) / (max - min);
        }
        return image;
      }
      async function run(key) {
        const image = variant(key),
          scale = width / image.width;
        const result = await detector.detect(image);
        return result.hits.map((h) => ({
          ...h,
          points: h.points.map((x) => x * scale),
        }));
      }
      if (mode === "diagnose" || mode === "adaptive") {
        for (const [sw, sh] of [
          [640, 480],
          [1280, 720],
          [1280, 960],
          [960, 720],
          [640, 360],
        ]) {
          const tmp = document.createElement("canvas");
          tmp.width = sw;
          tmp.height = sh;
          drawScene(tmp, 6, "Glare");
          const scaled = tmp.getContext("2d").getImageData(0, 0, sw, sh);
          out({
            sw,
            sh,
            mode,
            hits: (await detector.detect(scaled)).hits.length,
          });
        }
        for (const sx of [54, 108])
          for (const sy of [54, 81, 108])
            for (const offset of [0, 0.5]) {
              const { default: codes } = await import("/src/rewind/codes.json");
              ctx.fillStyle = "white";
              ctx.fillRect(0, 0, width, height);
              ctx.fillStyle = "black";
              for (let i = 0; i < 36; i++)
                if (codes[0][i] === "1")
                  ctx.fillRect(
                    100 + ((i % 6) * sx) / 6,
                    100 + (Math.floor(i / 6) * sy) / 6 + offset,
                    sx / 6 + 0.15,
                    sy / 6 + 0.15,
                  );
              ctx.fillStyle = "#fffe";
              ctx.fillRect(0, 0, width, height);
              out({
                width,
                sx,
                sy,
                offset,
                mode,
                hits: (await run("raw")).length,
              });
            }
        for (const name of ["Original", "Blur", "Noise", "Occlude", "Glare"]) {
          drawScene(canvas, 6, name);
          const data = read().data;
          let min = 255,
            max = 0;
          for (let i = 0; i < data.length; i += 4) {
            min = Math.min(min, data[i]);
            max = Math.max(max, data[i]);
          }
          for (const key of ["raw", "stretch", "gamma", "smooth", "half"])
            out({
              width,
              name,
              key,
              min,
              max,
              ids: (await run(key)).map((h) => h.id).sort((a, b) => a - b),
            });
        }
        for (const side of [42, 54, 72, 90, 108]) {
          for (const shade of [0, 221, 238, 255]) {
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, width, height);
            const { default: codes } = await import("/src/rewind/codes.json");
            ctx.fillStyle = "rgb(" + [shade, shade, shade].join(",") + ")";
            for (let i = 0; i < 36; i++)
              if (codes[0][i] === "1")
                ctx.fillRect(
                  100 + ((i % 6) * side) / 6,
                  100 + (Math.floor(i / 6) * side) / 6,
                  side / 6,
                  side / 6,
                );
            out({
              width,
              side,
              shade,
              ids: (await run("raw")).map((o) => o.id),
            });
          }
        }
        continue;
      }
      for (const seed of seeds[
        mode === "evaluation" ? "evaluation" : "development"
      ])
        for (const { name, expected } of cases) {
          const { targets, selected } = render(canvas, seed, name, drawScene);
          for (const key of api
            ? ["raw", "selected"]
            : ["raw", "stretch", "gamma", "smooth", "half"]) {
            const tracker = new SpatialTracker(),
              guard = key === "selected" ? new api.ObservationGuard() : null;
            let s, verdict, hits;
            const times = [];
            for (let i = 0; i < (api ? 5 : 3); i++) {
              const start = performance.now();
              if (guard) {
                const image = read(),
                  quality = guard.inspect(image);
                hits = (await detector.detect(image)).hits;
                s = tracker.update(hits, width, height, i, i * 110);
                verdict = guard.review(s, quality, i * 110);
              } else {
                hits = await run(key);
                s = tracker.update(hits, width, height, i, i * 110);
              }
              times.push(performance.now() - start);
            }
            const list = objects(s),
              pool = [...list];
            let tp = 0,
              matched = 0,
              error = 0,
              angle = 0,
              angles = 0;
            for (const t of targets) {
              const best = pool.sort(
                (a, b) => distance(a.center, t) - distance(b.center, t),
              )[0];
              if (!best || distance(best.center, t) > width * 0.025) continue;
              pool.splice(pool.indexOf(best), 1);
              matched++;
              if (t.id !== best.id) continue;
              tp++;
              error += distance(t, best.center);
              if (s.plane && best.state === "Stable") {
                angle += angleDiff(t.angle, best.angle);
                angles++;
              }
            }
            const rows = guard
              ? api.judge(s, ref, verdict, s.time)
              : compare(s, ref);
            const accepted = [
              "Correct position",
              "Displaced",
              "Incorrect orientation",
              "Displaced and rotated",
            ];
            const decision = rows.some((r) => !accepted.includes(r.status))
              ? "hold"
              : rows.every((r) => r.status === accepted[0])
                ? "match"
                : "change";
            const exact =
              decision === expected &&
              (decision === "hold" ||
                rows.every(
                  ({ id, status }) =>
                    status ===
                    (id === selected && name === "rotate"
                      ? accepted[2]
                      : (id === selected && name.startsWith("move")) ||
                          (name === "exchange" &&
                            [selected, (selected + 1) % 6].includes(id))
                        ? accepted[1]
                        : accepted[0]),
                ));
            out({
              width,
              seed,
              name,
              key,
              expected,
              decision,
              exact,
              n: targets.length,
              m: list.length,
              matched,
              tp,
              error,
              angle,
              angles,
              times,
              ambiguous: list.filter((o) => o.state !== "Stable").length,
              quality: verdict?.level,
            });
          }
        }
    }
    detector.close();
  }, mode);
} finally {
  await browser.close();
  await server.close();
}
