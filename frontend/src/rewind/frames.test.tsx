import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  diagnose,
  displayRegion,
  initialRegion,
  pixels,
  Sampler,
  SyntheticFrameSource,
  percentile,
} from "./frames";
import { CameraSession, describeError } from "./session";
import { request, RequestError } from "../account";
vi.mock("../account", async (original) => ({
  ...(await original<typeof import("../account")>()),
  request: vi.fn(),
}));
const api = vi.mocked(request);
const acquire = vi.fn<() => Promise<MediaStream>>();
function media() {
  const stop = vi.fn(),
    track = Object.assign(new EventTarget(), { stop, readyState: "live" });
  const stream = Object.assign(new EventTarget(), {
    getTracks: () => [track],
    getVideoTracks: () => [track],
  }) as unknown as MediaStream;
  return { stop, stream, track };
}
function build(consent = true) {
  const end = vi.fn(),
    video = document.createElement("video");
  video.pause = vi.fn();
  video.play = async () => {};
  const session = new CameraSession({
    live: true,
    consent,
    device: "choice",
    pattern: "Normal lighting",
    width: 640,
    height: 480,
    rate: 10,
    video,
    canvas: document.createElement("canvas"),
    region: () => initialRegion,
    status: vi.fn(),
    stats: vi.fn(),
    end,
  });
  return { session, end, video };
}
const grant = { ticket: crypto.randomUUID(), remaining_ms: 60000 };
beforeEach(() => {
  api.mockReset().mockResolvedValue(grant);
  acquire.mockReset();
  vi.stubGlobal("isSecureContext", true);
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: acquire },
    configurable: true,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    canvas: { width: 0 },
  } as unknown as CanvasRenderingContext2D);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "mediaDevices");
});
test("crop converts normalized coordinates without mirroring the source", () => {
  const r = { x: 5, y: 10, w: 50, h: 80 };
  expect(displayRegion(r, true).x).toBe(45);
  expect(displayRegion(displayRegion(r, true), true)).toEqual(r);
  expect(pixels(r, 1280, 720)).toEqual({ x: 64, y: 72, w: 640, h: 576 });
  expect(pixels(r, 640, 480)).toEqual({ x: 32, y: 48, w: 320, h: 384 });
});
test("luma, edges, motion and thresholds", () => {
  const black = diagnose(new Uint8ClampedArray(16), 2);
  expect(black).toMatchObject({
    brightness: 0,
    motion: null,
    sharpness: 0,
    lighting: "Too dark",
  });
  const white = diagnose(new Uint8ClampedArray(16).fill(255), 2, black.gray);
  expect(white).toMatchObject({
    brightness: 255,
    motion: 255,
    lighting: "Too bright",
  });
  const bar = new Uint8ClampedArray(16);
  bar.fill(255, 8);
  expect(diagnose(bar, 2)).toMatchObject({
    brightness: 127.5,
    sharpness: 127.5,
    lighting: "Within range",
  });
  expect(diagnose(bar, 2, diagnose(bar, 2).gray).motion).toBe(0);
});
test.each([5, 10, 15])("bounded latest-only sampling at %i fps", (fps) => {
  const s = new Sampler(fps);
  for (let i = 0; i < 300; i++) {
    s.take((i * 1000) / 30, i);
    expect(s.take((i * 1000) / 30, i)).toBe(false);
  }
  expect(s.count).toBeLessThanOrEqual(10 * fps + 1);
  expect(s.count).toBeGreaterThan(9 * fps);
  expect(s.skipped + s.count).toBe(300);
  expect(s.take(12000, 301, true)).toBe(false);
  expect(s.take(12001, 302)).toBe(true);
  expect(percentile([5, 4, 3, 2, 1], 0.95)).toBe(5);
});
test("no consent never calls Core or browser", async () => {
  const { session, end } = build(false);
  await session.start();
  expect(api).not.toHaveBeenCalled();
  expect(acquire).not.toHaveBeenCalled();
  expect(end).toHaveBeenCalledWith(expect.stringMatching(/consent/));
});
test.each([401, 403, 503])("Core failure %i fails closed", async (code) => {
  api.mockRejectedValueOnce(new RequestError(code));
  const { session, end } = build();
  await session.start();
  expect(acquire).not.toHaveBeenCalled();
  expect(end).toHaveBeenCalledOnce();
});
test("late permission releases every track and prevents a duplicate prompt", async () => {
  const { session, end } = build(),
    m = media();
  let resolve!: (s: MediaStream) => void;
  acquire.mockReturnValue(new Promise((r) => (resolve = r)));
  const starting = session.start();
  await vi.waitFor(() => expect(acquire).toHaveBeenCalledOnce());
  await session.start();
  session.stop();
  await build().session.start();
  resolve(m.stream);
  await starting;
  expect(m.stop).toHaveBeenCalledOnce();
  expect(end).toHaveBeenCalledOnce();
  expect(acquire).toHaveBeenCalledOnce();
});
test.each([
  "stop",
  "hidden",
  "disconnect",
  "pagehide",
  "revoked",
  "expired",
  "logout",
])("release tracks on %s", async (mode) => {
  vi.useFakeTimers();
  const m = media(),
    { session, end, video } = build();
  acquire.mockResolvedValue(m.stream);
  if (mode === "expired")
    api.mockResolvedValueOnce({ ...grant, remaining_ms: 100 });
  await session.start();
  expect(acquire).toHaveBeenCalledWith({
    audio: false,
    video: {
      deviceId: { exact: "choice" },
      width: { ideal: 640 },
      height: { ideal: 480 },
    },
  });
  expect(video.srcObject).toBe(m.stream);
  if (mode === "hidden") {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
  } else if (mode === "disconnect") m.track.dispatchEvent(new Event("ended"));
  else if (mode === "pagehide") window.dispatchEvent(new Event("pagehide"));
  else if (mode === "expired") await vi.advanceTimersByTimeAsync(110);
  else if (mode === "revoked" || mode === "logout") {
    api.mockRejectedValueOnce(new RequestError(mode === "logout" ? 401 : 403));
    await vi.advanceTimersByTimeAsync(2100);
  } else session.stop();
  expect(end).toHaveBeenCalledOnce();
  expect(video.srcObject).toBe(null);
  session.stop();
  expect(m.stop).toHaveBeenCalledOnce();
});
test.each([
  "NotAllowedError",
  "NotReadableError",
  "OverconstrainedError",
  "NotFoundError",
  "SecurityError",
  "TimeoutError",
  "NotSupportedError",
])("actionable error for %s", (name) => {
  expect(describeError(new DOMException("private detail", name))).not.toMatch(
    /private detail|processing failed/,
  );
});

test.each([
  [640, 480, 1280, 720],
  [1280, 720, 640, 480],
])("resolution change from %i recalibrates both axes", (w, h, nextW, nextH) => {
  const canvas = document.createElement("canvas");
  // Already painted surfaces isolate frame metadata from the rasterizer.
  const source = new SyntheticFrameSource(canvas, "Resolution change", w, h);
  canvas.dataset.pattern = "Resolution change" + w;
  expect(source.latest(1000)).toMatchObject({ width: w, height: h });
  canvas.dataset.pattern = "Resolution change" + nextW;
  expect(source.latest(2000)).toMatchObject({ width: nextW, height: nextH });
});
test("processing failure releases the camera and clears the preview", async () => {
  const m = media(),
    { session, video, end } = build();
  acquire.mockResolvedValue(m.stream);
  for (const [key, value] of Object.entries({
    readyState: 4,
    videoWidth: 640,
    videoHeight: 480,
  }))
    Object.defineProperty(video, key, { value });
  // The test context deliberately has no drawImage implementation.
  await session.start();
  expect(end).toHaveBeenCalledWith(
    expect.stringContaining("processing failed"),
  );
  expect(m.stop).toHaveBeenCalledOnce();
  expect(video.srcObject).toBeNull();
});
test("a late stream after a startup timeout is released", async () => {
  vi.useFakeTimers();
  const m = media(),
    { session, end } = build();
  let resolve!: (stream: MediaStream) => void;
  acquire.mockReturnValue(new Promise((r) => (resolve = r)));
  const starting = session.start();
  await vi.advanceTimersByTimeAsync(20001);
  expect(end).toHaveBeenCalledWith(expect.stringContaining("timed out"));
  resolve(m.stream);
  await starting;
  expect(m.stop).toHaveBeenCalledOnce();
});
