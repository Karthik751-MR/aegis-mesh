import type { VisionSession } from "./vision";
import { z } from "zod";
import { request, RequestError } from "../account";
import {
  CameraSource,
  SceneProcessor,
  Sampler,
  SyntheticFrameSource,
  percentile,
  type Region,
  type FrameSource,
  type Pattern,
} from "./frames";
const lease = z.object({
  ticket: z.uuid(),
  remaining_ms: z.number().int().positive().max(120000),
});
export function describeError(e: unknown) {
  if (e instanceof RequestError)
    return e.status === 401
      ? "Session expired. Sign in again."
      : e.status === 403 || e.status === 404
        ? "Preview denied or revoked by Core. Check your permissions and camera policies."
        : e.status === 429
          ? "Too many requests. Wait before starting again."
          : "Core could not confirm authorization. Check your connection.";
  const messages: Record<string, string> = {
    NotAllowedError:
      "Camera permission denied. Check browser site permissions and retry.",
    NotFoundError:
      "Camera unavailable or disconnected. Reconnect it and retry.",
    NotReadableError:
      "Camera busy or inaccessible. Close other camera apps and retry.",
    OverconstrainedError:
      "Camera settings unsupported. Choose another camera or resolution.",
    SecurityError: "Use a secure browser context on localhost or HTTPS.",
    NotSupportedError:
      "This browser cannot open a camera. Try a supported browser or synthetic input.",
    TimeoutError:
      "Camera startup timed out. Check browser permissions and retry.",
    AbortError: "Camera startup was interrupted. Try again.",
  };
  return (
    (e instanceof DOMException && messages[e.name]) ||
    "Local processing failed. Stop other workloads and retry."
  );
}
export type Stats = {
  width: number;
  height: number;
  seconds: number;
  fps: number;
  rate: number;
  skipped: number;
  median: number;
  p95: number;
  brightness: number;
  lighting: string;
  motion: number | null;
  sharpness: number;
  count: number;
};
type Options = {
  live: boolean;
  vision?: VisionSession;
  consent: boolean;
  device: string;
  pattern: Pattern;
  width: number;
  height: number;
  rate: number;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  region: () => Region;
  status: (s: string) => void;
  stats: (s: Stats) => void;
  end: (reason: string) => void;
};
const api = "/rewind/preview/";
function release(s: MediaStream) {
  for (const track of s.getTracks()) track.stop();
}
// The browser permission prompt cannot be aborted. Keep a single outstanding request across remounts.
let pending = false;
export class CameraSession {
  private controller = new AbortController();
  private stream?: MediaStream;
  private ticket?: string;
  private attempt = "";
  private animation = 0;
  private heartbeat = 0;
  private expiry = 0;
  private timeout = 0;
  private processor?: SceneProcessor;
  private started = false;
  private deadline = Infinity;
  constructor(private o: Options) {}
  private get closed() {
    return this.controller.signal.aborted;
  }
  private get scope() {
    return this.o.vision ? { analysis: true } : {};
  }
  private revoke(ticket: string) {
    void request(api + "stop", "POST", {
      ticket,
      attempt: this.attempt,
      ...this.scope,
    }).catch(() => {});
  }
  stop = (reason = "") => {
    if (this.closed) return;
    this.controller.abort();
    clearTimeout(this.timeout);
    clearTimeout(this.heartbeat);
    clearTimeout(this.expiry);
    cancelAnimationFrame(this.animation);
    if (this.stream) release(this.stream);
    this.stream = undefined;
    this.o.video.pause();
    this.o.video.srcObject = null;
    this.o.canvas.width = 0;
    delete this.o.canvas.dataset.pattern;
    this.processor?.clear();
    this.o.vision?.close();
    if (this.ticket) this.revoke(this.ticket);
    this.o.end(reason);
  };
  private authorize = async () => {
    const start = performance.now(),
      ticket = this.ticket;
    try {
      const data = lease.parse(
        await request(
          api + (ticket ? "check" : "start"),
          "POST",
          ticket
            ? { ticket, attempt: this.attempt, ...this.scope }
            : { attempt: this.attempt, consent: true, ...this.scope },
          AbortSignal.timeout(3000),
        ),
      );
      if (this.closed) {
        if (!ticket) this.revoke(data.ticket);
        return;
      }
      if (ticket && ticket !== data.ticket) throw new Error();
      this.ticket = data.ticket;
      this.deadline = Math.min(this.deadline, start + data.remaining_ms);
      if (performance.now() >= this.deadline) {
        this.stop(
          "Preview authorization expired. Start again with fresh consent.",
        );
        return;
      }
      clearTimeout(this.expiry);
      this.expiry = window.setTimeout(
        () =>
          this.stop(
            "Preview authorization expired. Start again with fresh consent.",
          ),
        this.deadline - performance.now(),
      );
      this.heartbeat = window.setTimeout(() => void this.authorize(), 2000);
    } catch (e) {
      this.stop(
        e instanceof RequestError
          ? describeError(e)
          : "Authorization unavailable. Check Core and start again.",
      );
    }
  };
  async start() {
    if (this.started || this.closed) return;
    this.started = true;
    const o = this.o,
      signal = this.controller.signal;
    const hidden = () => {
      if (document.hidden) this.stop("Page hidden. Start again when ready.");
    };
    document.addEventListener("visibilitychange", hidden, { signal });
    window.addEventListener("pagehide", () => this.stop(), { signal });
    hidden();
    if (this.closed) return;
    try {
      if (!o.live) {
        this.run(
          o.vision?.source(o.canvas, o.width, o.height) ??
            new SyntheticFrameSource(o.canvas, o.pattern, o.width, o.height),
        );
        return;
      }
      if (!o.consent)
        return this.stop("Give consent for this preview before starting.");
      if (!window.isSecureContext) throw new DOMException("", "SecurityError");
      if (!navigator.mediaDevices?.getUserMedia)
        throw new DOMException("", "NotSupportedError");
      if (pending)
        return this.stop("Close the previous browser permission prompt first.");
      this.attempt = crypto.randomUUID();
      o.status("Checking authorization");
      await this.authorize();
      if (this.closed) return;
      if (pending)
        return this.stop("Close the previous browser permission prompt first.");
      o.status("Waiting for camera");
      this.timeout = window.setTimeout(
        () => this.stop(describeError(new DOMException("", "TimeoutError"))),
        20000,
      );
      pending = true;
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            width: { ideal: o.width },
            height: { ideal: o.height },
            ...(o.device ? { deviceId: { exact: o.device } } : {}),
          },
        });
      } finally {
        pending = false;
      }
      if (
        this.closed ||
        document.hidden ||
        performance.now() >= this.deadline
      ) {
        release(stream);
        this.stop("Preview ended. Start again with fresh consent.");
        return;
      }
      this.stream = stream;
      const [track] = stream.getVideoTracks();
      if (
        !track ||
        track.readyState !== "live" ||
        stream.getTracks().length !== 1
      )
        throw new DOMException("", "NotFoundError");
      const lost = () =>
        this.stop("Camera disconnected. Reconnect it and start again.");
      track.addEventListener("ended", lost, { signal });
      stream.addEventListener("inactive", lost, { signal });
      o.video.addEventListener("error", lost, { signal });
      o.video.srcObject = stream;
      await o.video.play();
      if (!this.closed) this.run(new CameraSource(o.video));
    } catch (e) {
      this.stop(describeError(e));
    }
  }
  private run(source: FrameSource) {
    const o = this.o,
      start = performance.now(),
      sampler = new Sampler(o.rate),
      processor = (this.processor = new SceneProcessor());
    const times: number[] = [];
    let last = -1,
      arrival = start,
      report = -Infinity,
      blocked = 0;
    const tick = () => {
      if (this.closed) return;
      const now = performance.now(),
        elapsed = now - start;
      if (document.hidden || now >= this.deadline)
        return this.stop("Preview ended. Start again with fresh consent.");
      try {
        const frame = source.latest(elapsed);
        if (frame && frame.sequence !== last) {
          if (last < 0) {
            clearTimeout(this.timeout);
            o.status(o.live ? "Camera active" : "Synthetic running");
          }
          arrival = now;
          last = frame.sequence;
          if (o.vision)
            void o.vision
              .sample(frame, o.region())
              .catch(() =>
                this.stop("Marker processing failed. Restart the session."),
              );
          if (sampler.take(now - start, frame.sequence, now < blocked)) {
            const before = performance.now();
            const result = processor.process(frame, o.region());
            times.push(performance.now() - before);
            if (times.length > 300) times.shift();
            if (!o.live && o.pattern === "Slow processing") blocked = now + 350;
            if (now - report >= 500) {
              report = now;
              const seconds = elapsed / 1000;
              o.stats({
                width: frame.width,
                height: frame.height,
                seconds,
                fps: seconds ? (sampler.seen - 1) / seconds : 0,
                rate: seconds ? (sampler.count - 1) / seconds : 0,
                skipped: sampler.skipped,
                count: sampler.count,
                median: percentile(times, 0.5),
                p95: percentile(times, 0.95),
                brightness: result.brightness,
                lighting: result.lighting,
                sharpness: result.sharpness,
                motion: result.motion,
              });
            }
          }
        }
        if (now - arrival > 2500)
          return this.stop(
            "Frames interrupted. Check the source and start again.",
          );
        this.animation = requestAnimationFrame(tick);
      } catch (e) {
        this.stop(describeError(e));
      }
    };
    tick();
  }
}
