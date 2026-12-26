import type { Evidence } from "./quality";
import type { Hit } from "./detector";
export type Point = { x: number; y: number };
export const anchors = [46, 47, 48, 49];
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const delta = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;
export const angleDiff = (a: number, b: number) => Math.abs(delta(a, b));
export const heading = (a: Point, b: Point) =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const unit = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
type Transform = (p: Point) => Point;
// Solve the eight homogeneous constraints with h33 fixed to one.
function project(from: Point[], to: Point[]): Transform | undefined {
  const rows = from.flatMap(({ x, y }, i) => {
    const { x: u, y: v } = to[i];
    return [
      [x, y, 1, 0, 0, 0, -x * u, -y * u, u],
      [0, 0, 0, x, y, 1, -x * v, -y * v, v],
    ];
  });
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++)
      if (Math.abs(rows[j][i]) > Math.abs(rows[i][i]))
        [rows[j], rows[i]] = [rows[i], rows[j]];
    const pivot = rows[i][i];
    if (Math.abs(pivot) < 1e-8) return;
    rows[i] = rows[i].map((v) => v / pivot);
    for (let j = 0; j < 8; j++)
      if (j !== i) rows[j] = rows[j].map((v, k) => v - rows[i][k] * rows[j][i]);
  }
  const [a, b, c, d, e, f, g, h] = rows.map((r) => r[8]);
  return ({ x, y }) => ({
    x: (a * x + b * y + c) / (g * x + h * y + 1),
    y: (d * x + e * y + f) / (g * x + h * y + 1),
  });
}
export function calibrate(points: Point[]) {
  if (
    points.length !== 4 ||
    points.some(
      (p) => ![p.x, p.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
    )
  )
    return;
  for (let i = 0; i < 4; i++) {
    const a = points[i],
      b = points[(i + 1) % 4],
      c = points[(i + 2) % 4];
    if (
      distance(a, b) < 0.15 ||
      (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < 0.05
    )
      return;
  }
  const forward = project(points, unit),
    back = project(unit, points);
  if (
    !forward ||
    !back ||
    points.some((p, i) => !(distance(forward(p), unit[i]) < 1e-5))
  )
    return;
  return { forward, back, points };
}
export type State =
  | "New"
  | "Visible"
  | "Stable"
  | "Moving"
  | "Temporarily unobserved"
  | "Lost"
  | "Duplicate identity"
  | "Uncertain";
export type Pose = Point & { id: number; angle: number };
export type Observation = Pose & {
  overlay?: { corners: Point[]; center: Point };
  corners: Point[];
  center: Point;
  image: Point;
  width: number;
  height: number;
  frame: number;
  time: number;
  state: State;
  streak: number;
  minSide: number;
  ratio: number;
};
export type Snapshot = {
  evidence?: Evidence;
  version: 1;
  frame: number;
  time: number;
  rows: Observation[];
  calibrated: boolean;
  plane?: ReturnType<typeof calibrate>;
  width: number;
  height: number;
};
export const seen = (o: Observation) =>
  o.state !== "Lost" && o.state !== "Temporarily unobserved";
function measure(
  hit: Hit,
  width: number,
  height: number,
  frame: number,
  time: number,
): Observation {
  const corners = unit.map((_, i) => ({
    x: hit.points[i * 2],
    y: hit.points[2 * i + 1],
  }));
  const [a, b, c, d] = corners;
  const sides = corners.map((p, i) => distance(p, corners[(i + 1) % 4]));
  const minSide = Math.min(...sides),
    ratio = minSide / Math.max(...sides);
  const center = project(unit, corners)?.({ x: 0.5, y: 0.5 }) ?? a;
  const image = { x: center.x / width, y: center.y / height };
  return {
    id: hit.id,
    corners,
    center,
    image,
    ...image,
    angle: heading(a, b),
    width: (distance(a, b) + distance(c, d)) / 2,
    height: (distance(a, d) + distance(b, c)) / 2,
    frame,
    time,
    minSide,
    ratio,
    streak: 1,
    state: minSide >= 18 && ratio >= 0.45 ? "New" : "Uncertain",
  };
}
export class SpatialTracker {
  private last?: Snapshot;
  constructor(private windowSize = 3) {}
  update(
    hits: Hit[],
    width: number,
    height: number,
    frame: number,
    time: number,
    calibrated = true,
  ): Snapshot {
    const rows = hits.map((h) => measure(h, width, height, frame, time));
    for (const r of rows)
      if (rows.filter((s) => s.id === r.id).length > 1)
        r.state = "Duplicate identity";
    const marks = anchors
      .map((id) => rows.find((r) => r.id === id && r.state === "New"))
      .filter((r): r is Observation => !!r);
    const plane = calibrated ? calibrate(marks.map((r) => r.image)) : undefined;
    const last = this.last;
    const previous =
      last &&
      last.width === width &&
      last.height === height &&
      last.calibrated === calibrated &&
      !!last.plane === !!plane &&
      time - last.time < 1200
        ? last.rows
        : [];
    for (const o of rows) {
      if (o.state !== "New") continue;
      if (plane) {
        const projectPixel = (p: Point) =>
          plane.forward({ x: p.x / width, y: p.y / height });
        const p = plane.forward(o.image);
        o.x = p.x;
        o.y = p.y;
        o.angle = heading(
          projectPixel(o.corners[0]),
          projectPixel(o.corners[1]),
        );
        if (
          !anchors.includes(o.id) &&
          ![o.x, o.y].every((n) => n >= 0 && n <= 1)
        ) {
          o.state = "Uncertain";
          continue;
        }
      } else if (calibrated && !anchors.includes(o.id)) {
        o.state = "Uncertain";
        continue;
      }
      const old = previous.find((r) => r.id === o.id);
      if (
        !old ||
        !seen(old) ||
        old.state === "Duplicate identity" ||
        old.state === "Uncertain"
      )
        continue;
      if (distance(o, old) > 0.012 || angleDiff(o.angle, old.angle) > 5) {
        o.state = "Moving";
        continue;
      }
      // Smooth display-only jitter without altering pixel evidence or lagging camera shifts.
      const prior = old.overlay ?? old;
      if (
        o.corners.every(
          (p, i) => distance(prior.corners[i], p) <= width * 0.006,
        )
      ) {
        const blend = (p: Point, q: Point) => ({
          x: (p.x + q.x) / 2,
          y: (p.y + q.y) / 2,
        });
        o.overlay = {
          center: blend(o.center, prior.center),
          corners: o.corners.map((p, i) => blend(p, prior.corners[i])),
        };
      }
      o.x = (o.x + old.x) / 2;
      o.y = (o.y + old.y) / 2;
      o.angle = old.angle + delta(o.angle, old.angle) / 2;
      o.streak = Math.min(this.windowSize, old.streak + 1);
      o.state = o.streak >= this.windowSize ? "Stable" : "Visible";
    }
    for (const r of previous)
      if (time - r.time < 2500 && !rows.some((o) => o.id === r.id))
        rows.push({
          ...r,
          streak: 0,
          state: time - r.time < 1000 ? "Temporarily unobserved" : "Lost",
        });
    return (this.last = {
      version: 1,
      frame,
      time,
      rows,
      plane,
      calibrated,
      width,
      height,
    });
  }
}
export type Reference = {
  version: 1;
  revision: number;
  objects: Pose[];
  calibrated: boolean;
  anchors?: Point[];
  position: number;
  angle: number;
};
export const objects = (s: Snapshot) =>
  s.rows.filter((r) => !anchors.includes(r.id));
export function remember(
  s: Snapshot,
  revision: number,
  position = 0.04,
  angle = 15,
): Reference | undefined {
  const list = objects(s);
  if (
    !list.length ||
    (s.calibrated && !s.plane) ||
    s.rows.some((o) => o.state !== "Stable") ||
    new Set(list.map((o) => o.id)).size !== list.length ||
    !(position > 0 && position <= 0.25 && angle > 0 && angle <= 90)
  )
    return;
  return {
    version: 1,
    revision,
    calibrated: s.calibrated,
    anchors: s.plane?.points,
    position,
    angle,
    objects: list.map(({ id, x, y, angle }) => ({ id, x, y, angle })),
  };
}
export function compare(s: Snapshot, ref: Reference) {
  const rows = objects(s);
  return Array.from(
    new Set([...ref.objects, ...rows.filter(seen)].map((o) => o.id)),
  ).map((id) => {
    const r = ref.objects.find((o) => o.id === id),
      o = rows.find((o) => o.id === id);
    if (s.calibrated !== ref.calibrated || (ref.calibrated && !s.plane))
      return { id, status: "Calibration unavailable" };
    if (!o || o.state === "Lost")
      return { id, status: "Missing or unconfirmed" };
    if (
      o.state === "Duplicate identity" ||
      o.state === "Temporarily unobserved"
    )
      return { id, status: o.state };
    if (o.state !== "Stable") return { id, status: "Uncertain" };
    if (!r) return { id, status: "Unexpected marker" };
    const displacement = distance(r, o),
      rotation = angleDiff(o.angle, r.angle);
    const moved = displacement > ref.position,
      turned = rotation > ref.angle;
    const peer = moved
      ? ref.objects.find(
          (p) =>
            p.id !== id &&
            distance(p, o) <= ref.position &&
            rows.some(
              (t) =>
                t.id === p.id &&
                t.state === "Stable" &&
                distance(t, r) <= ref.position,
            ),
        )
      : undefined;
    return {
      id,
      displacement,
      rotation,
      peer: peer?.id,
      status: moved
        ? turned
          ? "Displaced and rotated"
          : "Displaced"
        : turned
          ? "Incorrect orientation"
          : "Correct position",
    };
  });
}
