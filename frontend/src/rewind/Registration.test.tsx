import { expect, test } from "vitest";
import { eligible, validName } from "./Registration";
import { SpatialTracker } from "./spatial";
import { ObservationGuard } from "./quality";
const names = { 1: { name: "Notebook", source: "User confirmed" as const } };
test.each(["", "  ", "NoTEbook", "Ｎotebook", "x".repeat(65), "Pen\u202eBox"])(
  "refuses invalid or duplicate name %s",
  (name) => expect(validName(name, names, 0)).toBeUndefined(),
);
test("normalizes whitespace and allows same identity edits", () => {
  expect(validName(" Pen   case ", names, 2)).toBe("Pen case");
  expect(validName("Notebook", names, 1)).toBe("Notebook");
});
test("only a fresh, stable unique sighting allows registration", () => {
  const tracker = new SpatialTracker(),
    guard = new ObservationGuard();
  function frame(t: number, duplicate = false) {
    const hit = { id: 0, points: [100, 100, 150, 100, 150, 150, 100, 150] };
    const s = tracker.update(
      duplicate ? [hit, hit] : [hit],
      640,
      480,
      t,
      t * 100,
      false,
    );
    s.evidence = guard.review(
      s,
      {
        low: 0,
        high: 255,
        edges: 255,
        adjusted: false,
        motion: 0,
        tiles: [],
        flat: 0,
        clip: 0,
      },
      s.time,
    );
    return s;
  }
  expect(eligible(frame(1), 0, 100)).toBe(false);
  frame(2);
  const s = frame(3);
  expect(eligible(s, 0, 300)).toBe(true);
  expect(eligible(s, 0, 1300)).toBe(false);
  expect(eligible(frame(4, true), 0, 400)).toBe(false);
});
