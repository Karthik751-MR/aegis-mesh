import { afterEach, expect, test, vi } from "vitest";
import { MarkerDetector } from "./detector";
import { VisionSession } from "./vision";
import type { Detection } from "./detector";
import { initialRegion } from "./frames";
class FakeWorker {
  static current: FakeWorker;
  terminate = vi.fn();
  postMessage = vi.fn();
  onmessage?: (e: { data: unknown }) => void;
  onerror?: () => void;
  constructor() {
    FakeWorker.current = this;
  }
}
function setup() {
  vi.stubGlobal("Worker", FakeWorker);
  return new MarkerDetector();
}
const frame = {
  width: 2,
  height: 2,
  data: new Uint8ClampedArray(16),
} as ImageData;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
test("invalid or oversized image data is refused before posting", async () => {
  const d = setup();
  for (const invalid of [
    { ...frame, width: 0 },
    { ...frame, width: 1281 },
    { ...frame, height: 961 },
    { ...frame, data: new Uint8ClampedArray(2) },
  ]) {
    await expect(d.detect(invalid)).rejects.toThrow();
  }
  expect(FakeWorker.current.postMessage).not.toHaveBeenCalled();
  d.close();
});
test("no worker backlog, termination rejects pending frame and removes timers", async () => {
  vi.useFakeTimers();
  const d = setup();
  const pending = d.detect(frame);
  await expect(d.detect(frame)).rejects.toThrow();
  FakeWorker.current.onmessage?.({ data: true });
  await Promise.resolve();
  expect(FakeWorker.current.postMessage).toHaveBeenCalledTimes(2);
  d.close();
  await expect(pending).rejects.toThrow();
  expect(FakeWorker.current.terminate).toHaveBeenCalledOnce();
  expect(FakeWorker.current.onmessage).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});
test("worker timeout fails closed and rejects future work", async () => {
  vi.useFakeTimers();
  const d = setup();
  const pending = d.detect(frame);
  vi.advanceTimersByTime(10000);
  await expect(pending).rejects.toThrow();
  await expect(d.detect(frame)).rejects.toThrow();
  expect(FakeWorker.current.terminate).toHaveBeenCalledOnce();
});
test("crop maps corners back to source and invalidates outstanding work", async () => {
  vi.stubGlobal("Worker", FakeWorker);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
    getImageData: () => frame,
  } as unknown as CanvasRenderingContext2D);
  const scene = { count: 6, change: "Original", selected: 0 } as const;
  const publish = vi.fn();
  const v = new VisionSession(false, 3, publish, () => scene);
  const result: Detection = {
    hits: [{ id: 1, points: [0, 0, 40, 0, 40, 40, 0, 40] }],
    heap: 123,
  };
  const sample = {
    image: document.createElement("canvas"),
    width: 640,
    height: 480,
    sequence: 1,
  };
  const detect = vi
    .spyOn(MarkerDetector.prototype, "detect")
    .mockResolvedValue(result);
  await v.sample(sample, initialRegion);
  expect(publish.mock.lastCall?.[0].rows[0].center).toEqual({ x: 84, y: 68 });
  const later = new VisionSession(false, 3, publish, () => scene);
  const pending = later.sample(sample, initialRegion);
  later.reset();
  await pending;
  expect(publish.mock.lastCall?.[0]).toBeUndefined();
  expect(detect).toHaveBeenCalledTimes(2);
  v.close();
  later.close();
});
