import { test, expect } from "vitest";
import {
  SpatialTracker,
  angleDiff,
  calibrate,
  compare,
  remember,
} from "./spatial";
import codes from "./codes.json";
import type { Hit } from "./detector";
// First rotation from OpenCV 4.12.0 predefined_dictionaries.hpp, independent of the generator.
const published = [
  46386, 3994, 13101, 39238, 21662, 31181, 40494, 50418, 65242, 53078, 63889,
  4519, 3767, 10767, 9393, 9790, 18021, 26112, 27742, 30383, 34443, 45099,
  52437, 56706, 65095, 38001, 44260, 42324, 8483, 13423, 17429, 22450, 40655,
  61643, 2222, 2345, 6261, 1279, 3574, 7258, 5912, 10792, 12940, 14514, 9448,
  12011, 11583, 19300, 20526, 20499,
];
test("all rendered codes match published 4x4 payloads and border", () => {
  expect(codes).toHaveLength(50);
  codes.forEach((bits, id) => {
    let value = 0;
    for (let i = 0; i < 36; i++) {
      if (i < 6 || i >= 30 || i % 6 === 0 || i % 6 === 5)
        expect(bits[i]).toBe("1");
      else value = 2 * value + Number(bits[i] === "0");
    }
    expect(value).toBe(published[id]);
  });
});
const square = (id: number, x: number, y: number): Hit => ({
  id,
  points: [x - 15, y - 15, x + 15, y - 15, x + 15, y + 15, x - 15, y + 15],
});
const corners = [
  square(46, 50, 50),
  square(47, 450, 50),
  square(48, 450, 450),
  square(49, 50, 450),
];
const a = square(0, 100, 100),
  b = square(1, 300, 100);
function setup() {
  const t = new SpatialTracker();
  let time = 0;
  function sample(hits: Hit[], marks = corners) {
    return t.update([...marks, ...hits], 500, 500, ++time, time * 200);
  }
  function stable(hits: Hit[]) {
    sample(hits);
    sample(hits);
    return sample(hits);
  }
  const ref = remember(stable([a, b]), 1)!;
  return { sample, stable, ref };
}
test("wrap and projective roundtrip", () => {
  expect(angleDiff(179, -179)).toBe(2);
  const plane = calibrate([
    { x: 0, y: 0.1 },
    { x: 0.9, y: 0 },
    { x: 1, y: 0.8 },
    { x: 0.2, y: 1 },
  ])!;
  const p = plane.back(plane.forward({ x: 0.4, y: 0.6 }));
  expect(p.x).toBeCloseTo(0.4);
  expect(p.y).toBeCloseTo(0.6);
});
test("reject collapsed, missing and crossed anchors", () => {
  expect(calibrate([])).toBeUndefined();
  expect(calibrate(Array(4).fill({ x: 0.1, y: 0.1 }))).toBeUndefined();
  expect(
    calibrate([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
    ]),
  ).toBeUndefined();
});
test("duplicates and insufficient anchors abstain", () => {
  const { sample, ref } = setup();
  const d = sample([a, a, b]);
  expect(remember(d, 2)).toBeUndefined();
  expect(compare(d, ref)[0].status).toBe("Duplicate identity");
  expect(compare(sample([a, b], corners.slice(1)), ref)[0].status).toBe(
    "Calibration unavailable",
  );
});
test("occlusion is temporary then unconfirmed, returning identity restabilizes", () => {
  const { sample, stable, ref } = setup();
  expect(compare(sample([b]), ref)[0].status).toBe("Temporarily unobserved");
  for (let i = 0; i < 6; i++) sample([b]);
  expect(compare(sample([b]), ref)[0].status).toBe("Missing or unconfirmed");
  expect(compare(sample([a, b]), ref)[0].status).toBe("Uncertain");
  expect(compare(stable([a, b]), ref)[0].status).toBe("Correct position");
});
test("reference is independent and replaceable, correct positions preserved", () => {
  const { stable, ref } = setup();
  const moved = stable([square(0, 200, 100), b]);
  expect(compare(moved, ref).map((o) => o.status)).toEqual([
    "Displaced",
    "Correct position",
  ]);
  const next = remember(moved, 2)!;
  expect(next.revision).toBe(2);
  expect(compare(moved, next)[0].status).toBe("Correct position");
  expect(
    compare(stable([square(1, 100, 100), square(0, 300, 100)]), ref)[0].peer,
  ).toBe(1);
});
test("rotation and movement, then unexpected identity", () => {
  const { stable, ref } = setup();
  const shifted = square(0, 230, 200);
  shifted.points.push(...shifted.points.splice(0, 2));
  expect(
    compare(stable([shifted, b, square(8, 310, 240)]), ref).map(
      (r) => r.status,
    ),
  ).toEqual(["Displaced and rotated", "Correct position", "Unexpected marker"]);
});
