import {
  anchors,
  compare,
  distance,
  objects,
  seen,
  type Reference,
  type Snapshot,
} from "./spatial";

export type Level = "Reliable" | "Degraded" | "Uncertain" | "Unavailable";
export type Signal = {
  low: number;
  high: number;
  clip: number;
  edges: number;
  motion: number;
  adjusted: boolean;
  flat: number;
  tiles: number[];
  saturated?: number;
};
export type Evidence = {
  signal: Signal;
  level: Level;
  issues: string[];
  ready: boolean;
  last?: number;
  fps: number;
  time: number;
  frame: number;
  cameraShift: boolean;
  settled: boolean;
};
export const freshness = 1000;
// Raw, unenhanced image statistics. Sparse luminance samples and adjacent edge differences.
export class ObservationGuard {
  private prior?: Uint8Array;
  private plane?: Snapshot["plane"];
  private stable = 0;
  private adjusted = false;
  private lastSample = -Infinity;
  private lastFrame = -1;
  private last?: number;
  private times: number[] = [];
  constructor(private windowSize = 3) {}
  inspect({ data, width, height }: ImageData): Signal {
    const histogram = new Uint32Array(256),
      lo = new Uint8Array(48).fill(255),
      hi = new Uint8Array(48);
    const step = Math.max(1, Math.floor(width / 240));
    const samples = new Uint8Array(
      Math.ceil(width / step) * Math.ceil(height / step),
    );
    let n = 0,
      clip = 0,
      edge = 0,
      motion = 0;
    const luma = (i: number) =>
      (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
    for (let y = 0; y < height; y += step)
      for (let x = 0; x < width; x += step) {
        const index = 4 * (y * width + x),
          v = luma(index),
          tile = Math.floor((y * 6) / height) * 8 + Math.floor((x * 8) / width);
        histogram[v]++;
        if (v >= 250) clip++;
        lo[tile] = Math.min(lo[tile], v);
        hi[tile] = Math.max(hi[tile], v);
        if (x + 1 < width) edge = Math.max(edge, Math.abs(v - luma(index + 4)));
        if (y + 1 < height)
          edge = Math.max(edge, Math.abs(v - luma(index + 4 * width)));
        if (this.prior?.length === samples.length)
          motion += Math.abs(v - this.prior[n]);
        samples[n++] = v;
      }
    this.prior = samples;
    function quantile(f: number) {
      let total = 0;
      for (let i = 0; i < 256; i++) {
        total += histogram[i];
        if (total >= f * n) return i;
      }
      return 255;
    }
    const low = quantile(0.01),
      high = quantile(0.99),
      span = high - low;
    const adjusted = span >= 12 && span <= 40 && low >= 200;
    if (adjusted) {
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) lut[v] = (255 * (v - low)) / span;
      for (let i = 0; i < data.length; i += 4)
        data[i] = data[i + 1] = data[i + 2] = lut[luma(i)];
    }
    const tiles = Array.from(lo, (v, i) => hi[i] - v);
    return {
      low,
      high,
      clip: clip / n,
      edges: edge,
      motion: motion / n,
      adjusted,
      flat: tiles.filter((v) => v < 12).length,
      tiles,
      saturated: lo.filter((v) => v >= 250).length,
    };
  }
  review(s: Snapshot, signal: Signal, now: number): Evidence {
    const issues: string[] = [];
    const { low, high, edges, motion, adjusted } = signal;
    const previous = this.times.at(-1);
    if (
      previous !== undefined &&
      (now <= previous ||
        now - previous >= freshness ||
        s.time <= this.lastSample)
    ) {
      this.stable = 0;
      this.times = [];
    }
    this.times.push(now);
    if (this.times.length > 15) this.times.shift();
    const cameraShift =
      !!s.plane &&
      !!this.plane &&
      s.plane.points.some((p, i) => distance(p, this.plane!.points[i]) > 0.025);
    this.plane = s.plane;
    const current = s.rows.filter(seen);
    const missing = anchors.filter((id) => !current.some((o) => o.id === id));
    const stale =
      s.frame <= this.lastFrame ||
      now - s.time >= freshness ||
      now < s.time ||
      s.time <= this.lastSample;
    this.lastSample = Math.max(this.lastSample, s.time);
    this.lastFrame = s.frame;
    if (stale) issues.push("Observation expired. Wait for new frames.");
    if (current.some((o) => o.state === "Duplicate identity"))
      issues.push("Duplicate identity. Use one distinct label per object.");
    if (high < 36) issues.push("Very dark image. Improve the light.");
    else if (high - low < 12)
      issues.push(
        low >= 225
          ? "Bright, flat image. Check exposure and reflections."
          : "Low contrast. Check lighting and focus.",
      );
    else if (!adjusted && edges < Math.min(35, (high - low) * 0.16))
      issues.push("Weak edges. Check focus and hold the camera steady.");
    if (s.calibrated && !s.plane)
      issues.push(
        missing.length
          ? "Check visibility of calibration marker " + missing.join(", ") + "."
          : "Invalid anchor geometry. Check clockwise placement.",
      );
    if (cameraShift)
      issues.push("Camera or workspace shifted. Hold the view steady.");
    if (motion > 22)
      issues.push("Large image change. Wait for the scene to settle.");
    if (current.some((o) => o.minSide < 18))
      issues.push("Small markers. Check visibility or move the camera closer.");
    if (
      current.some((o) =>
        o.corners.some(
          (p) =>
            p.x < 2 || p.y < 2 || p.x >= s.width - 2 || p.y >= s.height - 2,
        ),
      )
    )
      issues.push("Marker near the frame edge. Check framing.");
    if (!objects(s).some(seen))
      issues.push("No object markers visible. Check the view.");
    if (s.plane) {
      const plane = s.plane;
      // Compare the extra corner evidence after rectification, independent of fitted centers.
      const areas = current
        .filter((o) => anchors.includes(o.id))
        .map((o) => {
          const quad = o.corners.map((p) =>
            plane.forward({ x: p.x / s.width, y: p.y / s.height }),
          );
          return (
            Math.abs(
              quad.reduce((sum, p, i) => {
                const next = quad[(i + 1) % 4];
                return sum + p.x * next.y - p.y * next.x;
              }, 0),
            ) / 2
          );
        });
      if (Math.min(...areas) < 0.55 * Math.max(...areas))
        issues.push(
          "Unequal anchor footprints. Check the plane and use equal-size anchors.",
        );
    }
    // A switch back to natural contrast requires a new confirmation window.
    if (adjusted !== this.adjusted) this.stable = 0;
    this.adjusted = adjusted;
    const usable = issues.length === 0;
    this.stable = usable ? Math.min(this.windowSize, this.stable + 1) : 0;
    const settled = this.stable >= this.windowSize;
    const ready = settled && s.rows.every((o) => o.state === "Stable");
    if (!ready && usable)
      issues.push("Wait for stable markers and check visibility.");
    if (adjusted)
      issues.push("Weak contrast enhanced. Check lighting and reflections.");
    if (ready && !adjusted) this.last = s.time;
    const level: Level =
      stale || !current.length || (s.calibrated && !s.plane)
        ? "Unavailable"
        : !ready
          ? "Uncertain"
          : adjusted
            ? "Degraded"
            : "Reliable";
    return {
      signal,
      level,
      issues,
      ready,
      last: this.last,
      settled,
      time: s.time,
      frame: s.frame,
      cameraShift,
      fps:
        this.times.length > 1
          ? (1000 * (this.times.length - 1)) / (now - this.times[0])
          : 0,
    };
  }
}

export function judge(
  s: Snapshot,
  reference: Reference,
  q: Evidence,
  now: number,
) {
  return compare(s, reference).map((r) => {
    if (
      q.frame !== s.frame ||
      q.time !== s.time ||
      now < s.time ||
      now - s.time >= freshness
    )
      return { id: r.id, status: "Insufficient fresh evidence" };
    if (
      [
        "Duplicate identity",
        "Calibration unavailable",
        "Temporarily unobserved",
        "Missing or unconfirmed",
      ].includes(r.status)
    )
      return r;
    if (q.cameraShift)
      return { id: r.id, status: "Camera or workspace movement" };
    if (!q.ready) return { id: r.id, status: "Unreliable observation" };
    if (
      r.displacement !== undefined &&
      (Math.abs(r.displacement - reference.position) < 0.005 ||
        Math.abs(r.rotation - reference.angle) < 2)
    )
      return { id: r.id, status: "Uncertain" };
    return r;
  });
}
export function visibilityHint(s: Snapshot, reference?: Reference) {
  if (!reference || (reference.calibrated && !s.plane)) return;
  const missing = reference.objects.filter(
    (r) => !s.rows.some((o) => o.id === r.id && seen(o)),
  );
  if (missing.length)
    return (
      "Missing or unconfirmed · " +
      missing.map((r) => "#" + r.id).join(", ") +
      ". Possible occlusion or poor visibility. Check framing, lighting and reflections."
    );
}

// The research scorer also counts provisional poses. The UI only releases
// results for a complete, reliable observation.
export function workspaceReport(
  s: Snapshot,
  reference: Reference,
  now: number,
) {
  if (!s.evidence) return [];
  const rows = judge(s, reference, s.evidence, now);
  const paused =
    s.evidence.level !== "Reliable" ||
    rows.some(
      (r) => r.displacement === undefined && r.status !== "Unexpected marker",
    );
  return paused
    ? rows.map((r) =>
        r.displacement !== undefined || r.status === "Unexpected marker"
          ? { id: r.id, status: "Insufficient evidence" }
          : r,
      )
    : rows;
}
