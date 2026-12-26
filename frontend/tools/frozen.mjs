/* global document */
// Robustness v1. Keep rendering, splits and ground truth separate from Rewind.
export const seeds = {
  development: [23, 61],
  evaluation: [101, 283, 439, 677, 863, 1031],
};
const groups = {
  match: [
    "clean",
    "translation",
    "camera rotation",
    "perspective",
    "scaled",
    "dim",
    "compressed",
    "noise",
    "mild blur",
  ],
  change: [
    "move",
    "rotate",
    "exchange",
    "move + dim",
    "move + noise",
    "move + compress",
  ],
  hold: [
    "local clipping",
    "partial object",
    "duplicate",
    "missing anchor",
    "swapped anchors",
    "severe blur",
    "whiteout",
    "negative",
    "partial anchor",
  ],
};
export const cases = Object.entries(groups).flatMap(([expected, names]) =>
  names.map((name) => ({ expected, name })),
);
export function render(canvas, seed, name, draw) {
  const w = canvas.width,
    h = canvas.height,
    ctx = canvas.getContext("2d", { willReadFrequently: true });
  const selected = seed % 6;
  const base = name.startsWith("move")
    ? "Move"
    : ({
        rotate: "Rotate",
        exchange: "Exchange",
        perspective: "Perspective",
        scaled: "Small",
        duplicate: "Duplicate",
        "missing anchor": "Missing anchor",
        "partial object": "Occlude",
        negative: "Negative",
      }[name] ?? "Original");
  const image = document.createElement("canvas");
  image.width = w;
  image.height = h;
  draw(image, 6, base, selected);
  const c = image.getContext("2d");
  const targets = Array.from({ length: 6 }, (_, id) => {
    const peer = (selected + 1) % 6;
    const slot =
      name === "exchange"
        ? id === selected
          ? peer
          : id === peer
            ? selected
            : id
        : id;
    return {
      id,
      x: 200 + 120 * (slot % 3) + (id === selected && base === "Move" ? 38 : 0),
      y: 198 + 84 * Math.floor(slot / 3),
      angle: id === selected && base === "Rotate" ? 90 : 0,
    };
  });
  const focus = targets[selected];
  if (name === "duplicate")
    targets.push({ id: selected, x: 54, y: 238, angle: 0 });
  if (["whiteout", "negative"].includes(name)) targets.length = 0;
  c.save();
  c.scale(w / 640, h / 480);
  c.fillStyle = "white";
  if (name === "partial anchor") c.fillRect(561, 20, 25, 50);
  if (name === "swapped anchors") {
    const copy = document.createElement("canvas");
    copy.width = w;
    copy.height = h;
    copy.getContext("2d").drawImage(image, 0, 0);
    for (const x of [52, 588])
      c.drawImage(
        copy,
        ((640 - x - 24) * w) / 640,
        (20 * h) / 480,
        (48 * w) / 640,
        (48 * h) / 480,
        x - 24,
        20,
        48,
        48,
      );
  }
  if (name === "local clipping") {
    c.beginPath();
    c.arc(focus.x + 4, focus.y, 30, 0, 2 * Math.PI);
    c.fill();
  }
  if (name === "whiteout") c.fillRect(0, 0, 640, 480);
  c.restore();
  const dx = (seed % 13) - 6 + (name === "translation" ? 16 : 0),
    dy = (seed % 11) - 5;
  const angle = name === "camera rotation" ? 0.04 : 0;
  ctx.save();
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2 + (dx * w) / 640, h / 2 + (dy * h) / 480);
  ctx.rotate(angle);
  if (name.includes("blur"))
    ctx.filter = "blur(" + (name === "severe blur" ? 10 : 1.25) + "px)";
  ctx.drawImage(image, -w / 2, -h / 2);
  ctx.restore();
  if (name.includes("dim") || name.includes("compress")) {
    ctx.fillStyle = name.includes("dim")
      ? "rgba(0,0,0,0.68)"
      : "rgba(255,255,255," + (1 - (14 + (seed % 13)) / 255) + ")";
    ctx.fillRect(0, 0, w, h);
  }
  if (name.includes("noise") || name === "negative" || name === "whiteout") {
    let n = seed;
    for (let i = 0; i < (name === "whiteout" ? 70 : 2600); i++) {
      n = (n * 16807) % 2147483647;
      ctx.fillStyle =
        name === "whiteout" ? "#fefefe" : i % 2 ? "white" : "black";
      ctx.fillRect(n % w, Math.floor(n / w) % h, 2, 2);
    }
  }
  for (const p of targets) {
    if (name === "perspective") {
      const f = 1 + (0.25 * p.y) / 480;
      p.x = 320 + (p.x - 320) / f;
      p.y /= f;
    }
    const x = ((p.x - 320) * w) / 640,
      y = ((p.y - 240) * h) / 480;
    p.x = w / 2 + (dx * w) / 640 + x * Math.cos(angle) - y * Math.sin(angle);
    p.y = h / 2 + (dy * h) / 480 + x * Math.sin(angle) + y * Math.cos(angle);
  }
  return { targets, selected };
}
