import codes from "./codes.json";
export const changes = [
  "Original",
  "Move",
  "Rotate",
  "Move and rotate",
  "Exchange",
  "Hide",
  "Unknown",
  "Duplicate",
  "Dim",
  "Glare",
  "Blur",
  "Noise",
  "Perspective",
  "Camera shift",
  "Missing anchor",
  "Occlude",
  "Small",
  "Empty",
  "Negative",
] as const;
export type Change = (typeof changes)[number];
export function drawScene(
  canvas: HTMLCanvasElement,
  count: number,
  change: Change,
  selected = 0,
  photos?: HTMLImageElement[],
) {
  const c = canvas.getContext("2d")!,
    w = canvas.width,
    h = canvas.height;
  c.save();
  c.fillStyle = "white";
  c.fillRect(0, 0, w, h);
  if (photos) {
    const scale = Math.min(w / 640, h / 480);
    c.translate((w - 640 * scale) / 2, (h - 480 * scale) / 2);
    c.scale(scale, scale);
  } else c.scale(w / 640, h / 480);
  if (change === "Camera shift") c.translate(22, -14);

  function marker(id: number, x: number, y: number, side = 54, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate((angle * Math.PI) / 180);
    c.fillStyle = "black";
    const step = side / 6;
    for (let i = 0; i < 36; i++)
      if (codes[id][i] === "1")
        c.fillRect(
          ((i % 6) - 3) * step,
          (Math.floor(i / 6) - 3) * step,
          step + 0.15,
          step + 0.15,
        );
    c.restore();
  }
  if (change === "Negative") {
    c.fillStyle = "black";
    c.fillRect(90, 100, 100, 100);
    c.strokeRect(230, 150, 200, 200);
  } else if (change !== "Empty") {
    [
      [52, 44],
      [588, 44],
      [588, 436],
      [52, 436],
    ].forEach(([x, y], i) => {
      if (i !== 3 || change !== "Missing anchor") marker(46 + i, x, y, 42);
    });
    const cols = count === 6 ? 3 : 4,
      rows = Math.ceil(count / cols);
    for (let i = 0; i < count; i++) {
      const chosen = i === selected;
      if (chosen && change === "Hide") continue;
      const other = (selected + 1) % count;
      const slot =
        change === "Exchange"
          ? chosen
            ? other
            : i === other
              ? selected
              : i
          : i;
      const x =
          320 +
          ((slot % cols) - (cols - 1) / 2) * (photos ? 168 : 120) +
          (chosen && (change === "Move" || change === "Move and rotate")
            ? 38
            : 0),
        y =
          240 +
          (Math.floor(slot / cols) - (rows - 1) / 2) * (photos ? 184 : 84) +
          (photos ? 54 : 0);
      if (photos) {
        c.save();
        c.translate(x, y - 86);
        if (chosen && change === "Rotate") c.rotate(Math.PI / 2);
        c.drawImage(photos[i], -50, -50, 100, 100);
        c.restore();
      }
      marker(
        i,
        x,
        y,
        change === "Small" ? 24 : 54,
        chosen && change === "Rotate"
          ? 90
          : chosen && change === "Move and rotate"
            ? 30
            : 0,
      );
      if (chosen && change === "Occlude") {
        c.fillStyle = "white";
        c.fillRect(x - 30, y - 30, 25, 60);
      }
    }
    if (change === "Unknown" || change === "Duplicate")
      marker(change === "Unknown" ? 35 : selected, 54, 238, 42);
  }
  c.restore();
  if (change === "Perspective") {
    const copy = document.createElement("canvas");
    copy.width = w;
    copy.height = h;
    copy.getContext("2d")!.drawImage(canvas, 0, 0);
    c.fillStyle = "white";
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h * 0.8; y++) {
      const f = 1 - (0.25 * y) / h;
      c.drawImage(copy, 0, y / f, w, 1 / f / f, ((1 - f) * w) / 2, y, w * f, 1);
    }
    copy.width = 0;
  }
  if (change === "Dim" || change === "Glare") {
    c.fillStyle = change === "Dim" ? "#000a" : "#fffe";
    c.fillRect(0, 0, w, h);
  }
  if (change === "Blur") {
    c.save();
    c.filter = "blur(3px)";
    c.drawImage(canvas, 0, 0);
    c.restore();
  }
  if (change === "Noise") {
    let seed = 821;
    for (let i = 0; i < 5000; i++) {
      seed = (seed * 16807) % 2147483647;
      c.fillStyle = i % 2 ? "white" : "black";
      c.fillRect(seed % w, Math.floor(seed / w) % h, 2, 2);
    }
  }
}
