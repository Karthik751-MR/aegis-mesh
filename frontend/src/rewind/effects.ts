import type { Demo } from "./vision";
import type { drawScene } from "./scene";
export const defaults = {
  brightness: 100,
  glare: 0,
  blur: 0,
  noise: 0,
  shift: 0,
  zoom: 100,
};
export type Effects = typeof defaults;
export function paint(
  canvas: HTMLCanvasElement,
  demo: Demo,
  draw: typeof drawScene,
) {
  draw(canvas, demo.count, demo.change, demo.selected, demo.photos?.images);
  const e = demo.effects;
  if (!e) return;
  const ctx = canvas.getContext("2d")!,
    w = canvas.width,
    h = canvas.height;
  ctx.save();
  if (e.brightness !== 100 || e.blur || e.shift || e.zoom !== 100) {
    const copy = document.createElement("canvas");
    copy.width = w;
    copy.height = h;
    copy.getContext("2d")!.drawImage(canvas, 0, 0);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.filter = "brightness(" + e.brightness + "%) blur(" + e.blur + "px)";
    const zoom = e.zoom / 100;
    ctx.drawImage(
      copy,
      w * ((1 - zoom) / 2 + e.shift / 100),
      (h * (1 - zoom)) / 2,
      w * zoom,
      h * zoom,
    );
    ctx.restore();
    copy.width = 0;
  }
  let seed = 7811;
  for (let i = 0; i < e.noise * 600; i++) {
    seed = (seed * 16807) % 2147483647;
    ctx.fillStyle = i % 2 ? "black" : "white";
    ctx.fillRect(seed % w, Math.floor(seed / w) % h, 2, 2);
  }
  if (e.glare) {
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(0.36 * w, 0.41 * h, (w * e.glare) / 100, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
