export type Region = { x: number; y: number; w: number; h: number };
export const initialRegion: Region = { x: 10, y: 10, w: 80, h: 80 };
export function pixels(r: Region, width: number, height: number) {
  const x = Math.round((width * r.x) / 100),
    y = Math.round((height * r.y) / 100);
  return {
    x,
    y,
    w: Math.round((width * (r.x + r.w)) / 100) - x,
    h: Math.round((height * (r.y + r.h)) / 100) - y,
  };
}
export function displayRegion(r: Region, mirror: boolean) {
  return { ...r, x: mirror ? 100 - r.x - r.w : r.x };
}
export const patterns = [
  "Stationary",
  "Normal lighting",
  "Low lighting",
  "Overexposure",
  "Blur",
  "Motion",
  "Resolution change",
  "Interrupted frames",
  "Device removal",
  "Slow processing",
] as const;
export type Pattern = (typeof patterns)[number];
export type Frame = {
  image: HTMLVideoElement | HTMLCanvasElement;
  width: number;
  height: number;
  sequence: number;
};
export interface FrameSource {
  latest(time: number): Frame | undefined;
}
export class SyntheticFrameSource implements FrameSource {
  constructor(
    private canvas: HTMLCanvasElement,
    private pattern: Pattern,
    private width: number,
    private height: number,
  ) {}
  latest(time: number) {
    const sequence = Math.floor((time * 30) / 1000);
    if (this.pattern === "Interrupted frames" && time >= 1500) return;
    if (this.pattern === "Device removal" && time >= 2000)
      throw new DOMException("", "NotFoundError");
    const swap = this.pattern === "Resolution change" && time >= 2000;
    const w = swap ? (this.width === 640 ? 1280 : 640) : this.width,
      h = swap ? (w === 640 ? 480 : 720) : this.height;
    const canvas = this.canvas;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const c = canvas.getContext("2d")!;
    if (
      sequence === 0 ||
      this.pattern === "Motion" ||
      canvas.dataset.pattern !== this.pattern + w
    ) {
      canvas.dataset.pattern = this.pattern + w;
      c.save();
      c.setTransform(w / 960, 0, 0, h / 540, 0, 0);
      if (this.pattern === "Blur")
        c.filter = "blur(" + Math.ceil(w / 45) + "px)";
      c.fillStyle = "#243750";
      c.fillRect(-100, -100, 1160, 740);
      c.strokeStyle = "#39516e";
      c.lineWidth = 1;
      for (let x = 0; x < 960; x += 40) c.strokeRect(x, 0, 40, 540);
      for (let y = 0; y < 540; y += 40) c.strokeRect(0, y, 960, 40);
      c.translate(
        this.pattern === "Motion" ? Math.round(88 * Math.sin(sequence / 6)) : 0,
        0,
      );
      c.fillStyle = "#42dac0";
      c.beginPath();
      c.arc(248, 270, 97, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f8c775";
      c.beginPath();
      c.moveTo(478, 157);
      c.lineTo(591, 366);
      c.lineTo(365, 366);
      c.fill();
      c.fillStyle = "#9bbaff";
      c.fillRect(625, 178, 184, 184);
      c.fillStyle = "#16283f";
      for (let i = 0; i < 8; i++) c.fillRect(648 + i * 18, 206, 9, 128);
      c.restore();
      if (this.pattern === "Low lighting" || this.pattern === "Overexposure") {
        c.fillStyle = this.pattern === "Low lighting" ? "#000e" : "#fffe";
        c.fillRect(0, 0, w, h);
      }
    }
    return { image: canvas, width: w, height: h, sequence };
  }
}
export class CameraSource implements FrameSource {
  constructor(private video: HTMLVideoElement) {}
  latest() {
    const v = this.video;
    if (v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
    return {
      image: v,
      width: v.videoWidth,
      height: v.videoHeight,
      sequence:
        v.getVideoPlaybackQuality?.().totalVideoFrames ||
        Math.floor(v.currentTime * 1000),
    };
  }
}
export function diagnose(
  data: Uint8ClampedArray,
  width: number,
  previous?: Uint8Array,
) {
  const gray = new Uint8Array(data.length / 4);
  let sum = 0,
    motion = 0,
    edges = 0,
    n = 0;
  for (let i = 0; i < gray.length; i++) {
    const j = 4 * i,
      v = Math.round(
        0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2],
      );
    gray[i] = v;
    sum += v;
    if (previous) motion += Math.abs(v - previous[i]);
    if (i % width) {
      edges += Math.abs(v - gray[i - 1]);
      n++;
    }
    if (i >= width) {
      edges += Math.abs(v - gray[i - width]);
      n++;
    }
  }
  const brightness = sum / gray.length;
  return {
    gray,
    brightness,
    sharpness: edges / n,
    motion: previous ? motion / gray.length : null,
    lighting:
      brightness < 40
        ? "Too dark"
        : brightness > 215
          ? "Too bright"
          : "Within range",
  };
}
export interface FrameProcessor {
  process(frame: Frame, region: Region): ReturnType<typeof diagnose>;
  clear(): void;
}
export class SceneProcessor implements FrameProcessor {
  private context = document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true })!;
  private previous?: Uint8Array;
  private key = "";
  process(frame: Frame, region: Region) {
    const { image, width, height } = frame;
    const r = pixels(region, width, height),
      ctx = this.context;
    const key = [width, height, r.x, r.y, r.w, r.h].join();
    if (key !== this.key) {
      this.key = key;
      this.previous = undefined;
      ctx.canvas.width = 96;
      ctx.canvas.height = 54;
    }
    ctx.drawImage(image, r.x, r.y, r.w, r.h, 0, 0, 96, 54);
    const result = diagnose(
      ctx.getImageData(0, 0, 96, 54).data,
      96,
      this.previous,
    );
    this.previous = result.gray;
    return result;
  }
  clear() {
    this.previous?.fill(0);
    this.previous = undefined;
    if (this.context) this.context.canvas.width = 0;
    this.key = "";
  }
}
export class Sampler {
  private next = 0;
  private last = -1;
  skipped = 0;
  count = 0;
  seen = 0;
  constructor(private fps: number) {}
  take(time: number, sequence: number, busy = false) {
    if (sequence === this.last) return false;
    this.last = sequence;
    this.seen++;
    if (busy || time < this.next) {
      this.skipped++;
      return false;
    }
    this.count++;
    this.next = Math.max(this.next + 1000 / this.fps, time + 500 / this.fps);
    return true;
  }
}
export function percentile(values: number[], fraction: number) {
  return [...values].sort((a, b) => a - b)[
    Math.ceil(values.length * fraction) - 1
  ];
}
