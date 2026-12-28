import { ObservationGuard, freshness } from "./quality";
import { paint, type Effects } from "./effects";
import { MarkerDetector } from "./detector";
import { pixels, type Region, type Frame, type FrameSource } from "./frames";
import { drawScene, type Change } from "./scene";
import { SpatialTracker, type Snapshot } from "./spatial";
export type Demo = {
  photos?: import("./identity").ScenePhotos;
  effects?: Effects;
  count: number;
  change: Change;
  selected: number;
};
export class VisionSession {
  private detector?: MarkerDetector;
  private buffer = document.createElement("canvas");
  private busy = false;
  private next = 0;
  private scope = "";
  private generation = 0;
  private tracker: SpatialTracker;
  private guard: ObservationGuard;
  private stale = 0;
  constructor(
    private calibrated: boolean,
    private windowSize: number,
    private publish: (s?: Snapshot) => void,
    private config: () => Demo,
  ) {
    this.tracker = new SpatialTracker(windowSize);
    this.guard = new ObservationGuard(windowSize);
  }
  source(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
  ): FrameSource {
    canvas.width = width;
    canvas.height = height;
    let previous: Demo | undefined;
    return {
      latest: (time) => {
        const demo = this.config();
        if (previous !== demo) {
          paint(canvas, demo, drawScene);
          previous = demo;
        }
        return {
          image: canvas,
          width,
          height,
          sequence: Math.floor(time * 0.03),
        };
      },
    };
  }
  reset() {
    this.generation++;
    clearTimeout(this.stale);
    this.tracker = new SpatialTracker(this.windowSize);
    this.guard = new ObservationGuard(this.windowSize);
    this.publish();
  }
  close() {
    this.reset();
    this.detector?.close();
    this.buffer.width = 0;
  }
  async sample(frame: Frame, region: Region) {
    const { width, height, image, sequence } = frame;
    const rect = pixels(region, width, height),
      key = JSON.stringify([width, height, rect]);
    if (key !== this.scope) {
      this.reset();
      this.scope = key;
    }
    const now = performance.now();
    if (this.busy || now < this.next) return;
    this.busy = true;
    this.next = now + 100;
    const generation = this.generation,
      config = this.config();
    try {
      const scale = Math.min(1, 1280 / rect.w, 960 / rect.h);
      const w = Math.round(rect.w * scale),
        h = Math.round(rect.h * scale);
      if (this.buffer.width !== w || this.buffer.height !== h) {
        this.buffer.width = w;
        this.buffer.height = h;
      }
      const ctx = this.buffer.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, w, h);
      const detector = (this.detector ??= new MarkerDetector());
      const buffer = ctx.getImageData(0, 0, w, h);
      const signal = this.guard.inspect(buffer);
      const result = await detector.detect(buffer);
      if (
        generation !== this.generation ||
        config !== this.config() ||
        performance.now() - now >= freshness
      )
        return;
      const hits = result.hits.map(({ id, points }) => ({
        id,
        points: points.map((v, i) =>
          i % 2 ? rect.y + (v * rect.h) / h : rect.x + (v * rect.w) / w,
        ),
      }));
      const observation = this.tracker.update(
        hits,
        width,
        height,
        sequence,
        now,
        this.calibrated,
      );
      observation.evidence = this.guard.review(
        observation,
        signal,
        performance.now(),
      );
      this.publish(observation);
      clearTimeout(this.stale);
      this.stale = window.setTimeout(
        () => this.reset(),
        Math.max(0, now + freshness - performance.now()),
      );
    } finally {
      this.busy = false;
    }
  }
}
