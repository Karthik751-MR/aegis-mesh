import process from "node:process";
/* global console, document, performance, setTimeout */
import { chromium } from "@playwright/test";
import { createServer } from "vite";
const server = await createServer({
  server: { port: 5195, hmr: false, strictPort: true },
});
await server.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-device-for-media-stream", "--enable-precise-memory-info"],
});
try {
  await Promise.all(
    [640, 1280].map(async (width) => {
      const page = await browser.newPage();
      const cdp = await page.context().newCDPSession(page);
      await page.goto("http://127.0.0.1:5195/tools/vision.html");
      await page.exposeFunction("sample", async (metrics) => {
        await cdp.send("HeapProfiler.collectGarbage");
        const { usedSize } = await cdp.send("Runtime.getHeapUsage");
        const dom = await cdp.send("Memory.getDOMCounters");
        console.log(
          JSON.stringify({
            width,
            ...metrics,
            usedSize,
            ...dom,
            workers: page.workers().length,
          }),
        );
      });
      await page.evaluate(
        async ({ width, reliability }) => {
          const { MarkerDetector } = await import("/src/rewind/detector.ts");
          const { drawScene } = await import("/src/rewind/scene.ts");
          const { CameraSession } = await import("/src/rewind/session.ts");
          const { SceneProcessor, initialRegion, percentile } =
            await import("/src/rewind/frames.ts");
          const h = width === 640 ? 480 : 720;
          const released = [];
          let callbacks = 0;
          async function cycle() {
            const canvas = document.createElement("canvas"),
              video = document.createElement("video");
            const s = new CameraSession({
              live: false,
              video,
              canvas,
              pattern: "Stationary",
              width,
              height: h,
              rate: 10,
              region: () => initialRegion,
              stats: () => {
                callbacks++;
              },
              status: () => {},
              end: () => {},
            });
            released.push(
              new WeakRef(canvas),
              new WeakRef(video),
              new WeakRef(s),
            );
            await s.start();
            s.stop();
          }
          const pause = (t) => new Promise((r) => setTimeout(r, t));
          for (let i = 0; i < 20; i++) await cycle();
          await globalThis.sample({ phase: "warm" });
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          const { ObservationGuard } = await import("/src/rewind/quality.ts");
          const { SpatialTracker } = await import("/src/rewind/spatial.ts");
          const start = performance.now();
          for (let minute = 1; minute <= 5; minute++) {
            const guard = new ObservationGuard(),
              tracker = new SpatialTracker(),
              normal = [],
              degraded = [];
            const detector = new MarkerDetector(),
              processor = new SceneProcessor(),
              times = [];
            let misses = 0,
              heap;
            const t = performance.now();
            try {
              while (performance.now() - t < 60000) {
                const before = performance.now();
                const glare = reliability && Math.floor(times.length / 20) % 2;
                drawScene(
                  canvas,
                  6,
                  glare ? "Glare" : times.length % 2 ? "Original" : "Move",
                );
                processor.process(
                  { image: canvas, width, height: h, sequence: times.length },
                  initialRegion,
                );
                const image = ctx.getImageData(0, 0, width, h);
                const signal = reliability ? guard.inspect(image) : null;
                const result = await detector.detect(image);
                if (signal)
                  guard.review(
                    tracker.update(result.hits, width, h, times.length, before),
                    signal,
                    performance.now(),
                  );
                (glare ? degraded : normal).push(performance.now() - before);
                if (result.hits.length !== 10) misses++;
                heap = result.heap;
                times.push(performance.now() - before);
                await pause(Math.max(0, 100 - times.at(-1)));
              }
              const elapsed = performance.now() - t;
              await globalThis.sample({
                minute,
                elapsed,
                heap,
                n: times.length,
                ...(reliability
                  ? {
                      cold: times[0],
                      normalMedian: percentile(normal, 0.5),
                      normalP95: percentile(normal, 0.95),
                      degradedMedian: percentile(degraded, 0.5),
                      degradedP95: percentile(degraded, 0.95),
                    }
                  : {}),
                misses,
                median: percentile(times, 0.5),
                p95: percentile(times, 0.95),
                fps: (1000 * times.length) / elapsed,
              });
            } finally {
              processor.clear();
              detector.close();
            }
            for (let i = 0; i < 10; i++) await cycle();
            await pause(150);
            await globalThis.sample({
              phase: "disposed",
              minute,
              duration: performance.now() - start,
            });
            if (misses) throw Error("Clean marker dropout");
            const retained = released.filter((r) => r.deref()).length;

            await globalThis.sample({
              minute,
              phase: "retention",
              retained,
              checked: released.length,
              callbacks,
            });
            if (retained || callbacks !== 20 + minute * 10)
              throw Error("Check session retention or late callback");
          }
        },
        { width, reliability: process.argv.includes("--reliability") },
      );
    }),
  );
} finally {
  await browser.close();
  await server.close();
}
