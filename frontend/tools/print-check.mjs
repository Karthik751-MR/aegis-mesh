/* global document,Image,console */
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
const server = await createServer({ server: { port: 5195 } });
await server.listen();
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-device-for-media-stream"],
});
try {
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:5195/tools/vision.html");
  const pages = [1, 2, 3].map(
    (n) =>
      "data:image/png;base64," +
      execFileSync("pdftoppm", [
        "-singlefile",
        "-f",
        String(n),
        "-scale-to",
        "950",
        "-png",
        "public/markers/rewind.pdf",
      ]).toString("base64"),
  );
  await p.evaluate(async (pages) => {
    const { MarkerDetector } = await import("/src/rewind/detector.ts");
    const detector = new MarkerDetector();
    const ids = [...Array.from({ length: 18 }, (_, i) => i), 46, 47, 48, 49];
    const canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    try {
      for (const [i, url] of [
        ...pages,
        ...ids.map((id) => "/markers/" + id + ".svg"),
      ].entries()) {
        const image = new Image();
        image.src = url;
        await image.decode();
        canvas.width = image.width;
        canvas.height = image.height;
        ctx.drawImage(image, 0, 0);
        const { hits } = await detector.detect(
          ctx.getImageData(0, 0, canvas.width, canvas.height),
        );
        const wanted =
          i < 3
            ? [ids.slice(0, 6), ids.slice(6, 18), ids.slice(18)][i]
            : [ids[i - 3]];
        if (
          hits
            .map((o) => o.id)
            .sort((a, b) => a - b)
            .join() !== wanted.join()
        )
          throw Error("Print asset mismatch " + i);
      }
    } finally {
      detector.close();
    }
  }, pages);
  console.log("All 3 rasterized A4 pages and 22 SVGs decoded");
} finally {
  await browser.close();
  await server.close();
}
