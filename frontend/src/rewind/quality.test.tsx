import { expect, test } from "vitest";
import {
  ObservationGuard,
  workspaceReport,
  judge,
  visibilityHint,
  type Signal,
} from "./quality";
import { SpatialTracker, remember, angleDiff } from "./spatial";
const mark = (id: number, x: number, y: number, r = 15) => ({
  id,
  points: [x - r, y - r, x + r, y - r, x + r, y + r, x - r, y + r],
});
const anchors = [
  mark(46, 40, 40),
  mark(47, 440, 40),
  mark(48, 440, 440),
  mark(49, 40, 440),
];
const object = mark(1, 200, 200);
const good: Signal = {
  low: 0,
  high: 255,
  motion: 0,
  flat: 0,
  clip: 0,
  adjusted: false,
  tiles: [],
  edges: 255,
};
function setup(window = 3) {
  const tracker = new SpatialTracker(window),
    guard = new ObservationGuard(window);
  let tick = 0;
  function sample(items = [object], signal = good, plane = anchors) {
    const s = tracker.update(
      [...plane, ...items],
      480,
      480,
      ++tick,
      tick * 120,
    );
    return { s, q: guard.review(s, signal, s.time) };
  }
  function steady(items = [object], signal = good, plane = anchors) {
    for (let i = 1; i < window; i++) sample(items, signal, plane);
    return sample(items, signal, plane);
  }
  const start = steady(),
    ref = remember(start.s, 1)!;
  return { tracker, guard, ref, sample, steady, ...start };
}
test.each([0, 255, 120])("uniform %i cannot prove restoration", (v) => {
  const { s, ref, guard, sample } = setup();
  const pixels = new Uint8ClampedArray(32 * 32 * 4).fill(v);
  const signal = guard.inspect({
    width: 32,
    height: 32,
    data: pixels,
  } as ImageData);
  expect(signal.adjusted).toBe(false);
  const r = sample(undefined, signal);
  expect(judge(r.s, ref, r.q, r.s.time)[0].status).toBe(
    "Unreliable observation",
  );
  expect(r.q.issues.length).toBeGreaterThan(0);
  expect(r.q.last).toBe(s.time);
});
test("low span adjustment preserves evidence and cannot overwrite input measurements", () => {
  const data = new Uint8ClampedArray(4 * 100).fill(255);
  data.fill(238, 0, 100);
  const result = new ObservationGuard().inspect({
    data,
    width: 10,
    height: 10,
  } as ImageData);
  expect(result).toMatchObject({ low: 238, high: 255, adjusted: true });
  expect(data[0]).toBe(0);
});
test("stale and replayed observations fail before scoring", () => {
  const { s, q, ref, guard } = setup();
  expect(judge(s, ref, q, s.time + 1000)[0].status).toBe(
    "Insufficient fresh evidence",
  );
  expect(guard.review(s, good, s.time + 1).level).toBe("Unavailable");
});
test("duplicate and anchor loss outrank position", () => {
  const { sample, ref } = setup();
  const duplicate = sample([object, mark(1, 270, 180)]);
  expect(judge(duplicate.s, ref, duplicate.q, duplicate.s.time)[0].status).toBe(
    "Duplicate identity",
  );
  const broken = sample([object], good, anchors.slice(1));
  expect(broken.q.issues.join()).toContain("46");
  expect(judge(broken.s, ref, broken.q, broken.s.time)[0].status).toBe(
    "Calibration unavailable",
  );
});
test("four fitted centers alone cannot validate anchor footprints", () => {
  const { sample } = setup();
  const r = sample([object], good, [mark(46, 40, 40, 10), ...anchors.slice(1)]);
  expect(r.s.plane).toBeDefined();
  expect(r.q.issues.join()).toContain("Unequal");
  expect(r.q.ready).toBe(false);
});
test.each([3, 5, 8])("bad image requires %i fresh observations", (window) => {
  const { sample } = setup(window);
  expect(sample(undefined, { ...good, motion: 50 }).q.ready).toBe(false);
  for (let i = 1; i < window; i++) expect(sample().q.ready).toBe(false);
  expect(sample().q.ready).toBe(true);
});
test("occlusion never verifies the old position and fresh recovery is possible", () => {
  const { ref, sample, steady } = setup();
  const gap = sample([]);
  expect(visibilityHint(gap.s, ref)).toContain("occlusion");
  expect(judge(gap.s, ref, gap.q, gap.s.time)[0].status).toBe(
    "Temporarily unobserved",
  );
  expect(sample().q.ready).toBe(false);
  const current = steady();
  expect(judge(current.s, ref, current.q, current.s.time)[0].status).toBe(
    "Correct position",
  );
});
test("boundary band withholds near the threshold and supports circular headings", () => {
  const { ref, steady } = setup();
  for (const dx of [15, 16, 17]) {
    const { s, q } = steady([mark(1, 200 + dx, 200)]);
    expect(judge(s, ref, q, s.time)[0].status).toBe("Uncertain");
  }
  expect(angleDiff(-179, 179)).toBe(2);
});
test("coherent camera translation suspends decisions before recalibration", () => {
  const { ref, sample, steady } = setup();
  const moved = anchors.map((a) => ({
    ...a,
    points: a.points.map((p) => p + 15),
  }));
  const r = sample([mark(1, 215, 215)], good, moved);
  expect(r.q.cameraShift).toBe(true);
  expect(judge(r.s, ref, r.q, r.s.time)[0].status).toContain("movement");
  const next = steady([mark(1, 215, 215)], good, moved);
  expect(judge(next.s, ref, next.q, next.s.time)[0].status).toBe(
    "Correct position",
  );
});
test("provisional and incomplete poses cannot release a displacement", () => {
  const { ref, steady } = setup();
  const { s, q } = steady([mark(1, 250, 200)], { ...good, adjusted: true });
  s.evidence = q;
  expect(judge(s, ref, q, s.time)[0].status).toBe("Displaced");
  expect(workspaceReport(s, ref, s.time)[0].status).toBe(
    "Insufficient evidence",
  );
  const normal = steady([mark(1, 250, 200)]);
  normal.s.evidence = normal.q;
  expect(workspaceReport(normal.s, ref, normal.s.time)[0].status).toBe(
    "Displaced",
  );
  const extra = {
    ...ref,
    objects: [...ref.objects, { ...ref.objects[0], id: 2 }],
  };
  expect(
    workspaceReport(normal.s, extra, normal.s.time).map((r) => r.status),
  ).toEqual(["Insufficient evidence", "Missing or unconfirmed"]);
});
test("a 5 percent offset depends on the selected positional tolerance", () => {
  const { ref, steady } = setup();
  const { s, q } = steady([mark(1, 220, 200)]);
  expect(
    [0.02, 0.04, 0.06, 0.1].map(
      (position) => judge(s, { ...ref, position }, q, s.time)[0].status,
    ),
  ).toEqual(["Displaced", "Displaced", "Correct position", "Correct position"]);
});
test("angular tolerance sweep with the same 15 degree input", () => {
  const { s, q, ref } = setup();
  const objects = [{ ...ref.objects[0], angle: 15 }];
  expect(
    [5, 10, 15, 30].map(
      (angle) => judge(s, { ...ref, objects, angle }, q, s.time)[0].status,
    ),
  ).toEqual([
    "Incorrect orientation",
    "Incorrect orientation",
    "Uncertain",
    "Correct position",
  ]);
});
test("rectangular workspace scales axes independently", () => {
  const { steady } = setup();
  const wide = [...anchors.slice(0, 2), mark(48, 440, 240), mark(49, 40, 240)];
  const p = steady([mark(1, 200, 120)], good, wide).s.plane!;
  const center = p.forward({ x: 200 / 480, y: 120 / 480 });
  expect(p.forward({ x: 212 / 480, y: 120 / 480 }).x - center.x).toBeCloseTo(
    0.03,
  );
  expect(p.forward({ x: 200 / 480, y: 132 / 480 }).y - center.y).toBeCloseTo(
    0.06,
  );
});
test("pinhole parallax can mimic movement with exact anchor fit", () => {
  const { steady } = setup();
  const plane = steady().s.plane!;
  // Camera axis crosses x=240. At 20% of camera distance above
  // the plane, the off-axis image distance scales by 1.25.
  const x = (height: number) =>
    plane.forward({ x: (240 + 100 / (1 - height)) / 480, y: 0.5 }).x;
  expect(x(0.2) - x(0)).toBeCloseTo(0.0625);
});
test("one misplaced anchor biases an independent center check", () => {
  const { steady } = setup();
  const plane = steady(undefined, good, [
    mark(46, 100, 40),
    ...anchors.slice(1),
  ]).s.plane!;
  expect(plane.forward(plane.points[0]).x).toBeCloseTo(0);
  expect(Math.abs(plane.forward({ x: 0.5, y: 0.5 }).x - 0.5)).toBeGreaterThan(
    0.03,
  );
});
test("recovered contrast requires a new window of natural frames", () => {
  const { steady, sample } = setup();
  expect(steady(undefined, { ...good, adjusted: true }).q.level).toBe(
    "Degraded",
  );
  expect(sample().q.ready).toBe(false);
  expect(sample().q.ready).toBe(false);
  expect(sample().q.level).toBe("Reliable");
});
test("localized saturation survives a normal global range", () => {
  const data = new Uint8ClampedArray(80 * 60 * 4);
  for (let y = 0; y < 10; y++) data.fill(255, y * 320, y * 320 + 40);
  expect(
    new ObservationGuard().inspect({
      data,
      width: 80,
      height: 60,
    } as ImageData),
  ).toMatchObject({ low: 0, high: 255, saturated: 1, adjusted: false });
});
