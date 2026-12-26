import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Grid3X3,
  FlipHorizontal,
  Scan,
  ShieldCheck,
  MonitorPlay,
  Shapes,
  Play,
  Square,
  Activity,
  RefreshCw,
} from "lucide-react";
import type { Profile } from "../account";
import {
  initialRegion,
  displayRegion,
  pixels,
  patterns,
  SyntheticFrameSource,
  type Pattern,
  type Region,
} from "./frames";
import { CameraSession, type Stats } from "./session";
import "./rewind.css";

function Metrics({ data: s }: { data?: Stats }) {
  const rows = [
    ["Brightness", s && Math.round(s.brightness) + " / 255", s?.lighting],
    ["Edge strength", s?.sharpness.toFixed(1), "Sharpness estimate"],
    [
      "Motion",
      s?.motion?.toFixed(1),
      s?.motion == null
        ? "Compare two frames"
        : s.motion < 3
          ? "Steady"
          : "Changing",
    ],
    ["Preview", s && s.fps.toFixed(1) + " fps", "Observed frames"],
    [
      "Processing",
      s && s.rate.toFixed(1) + " fps",
      s ? s.skipped + " skipped" : "Latest frame only",
    ],
    [
      "Median latency",
      s && s.median.toFixed(2) + " ms",
      s ? "P95 · " + s.p95.toFixed(2) + " ms" : "Local processing",
    ],
  ];
  return (
    <section className="rw-panel">
      <h2>
        <Activity />
        Scene diagnostics
      </h2>
      <dl className="rw-metrics">
        {rows.map(([label, value, hint]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value ?? "—"}
              <small>{hint}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p>
        These estimates describe image quality. Rewind does not identify
        objects.
      </p>
    </section>
  );
}
export default function Rewind({ user }: { user: Profile }) {
  const allowed =
    user.roles.some((r) => r === "operator" || r === "administrator") &&
    ["governance.own", "consent.manage"].every((p) =>
      user.permissions.includes(p),
    );
  const [live, choose] = useState(false),
    [pattern, setPattern] = useState<Pattern>("Stationary"),
    [width, size] = useState(1280),
    height = width === 640 ? 480 : 720;
  const [rate, setRate] = useState(10),
    [device, setDevice] = useState(""),
    [devices, list] = useState<MediaDeviceInfo[]>([]),
    [permission, permit] = useState("Not requested"),
    [availability, setAvailability] = useState("Not checked");
  const [grid, setGrid] = useState(true),
    [mirror, setMirror] = useState(false),
    [present, setPresent] = useState(false),
    [consent, agree] = useState(false);
  const [status, setStatus] = useState("Ready"),
    [error, setError] = useState(""),
    [stats, setStats] = useState<Stats>();
  const [region, setRegion] = useState(initialRegion),
    current = useRef(region);
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    session = useRef<CameraSession | null>(null);
  const active = status !== "Ready";
  const view = displayRegion(region, mirror);
  const w = stats?.width ?? width,
    h = stats?.height ?? height;
  const crop = pixels(region, w, h);
  function adjust(r: Region) {
    current.current = r;
    setRegion(r);
  }
  useEffect(() => () => session.current?.stop(), []);
  useEffect(() => {
    if (!allowed && session.current)
      session.current.stop("Camera access is no longer authorized.");
  }, [allowed]);
  useEffect(() => {
    if (!live && !active && canvas.current)
      new SyntheticFrameSource(canvas.current, pattern, width, height).latest(
        0,
      );
  }, [live, active, pattern, width, height]);
  useEffect(() => {
    if (!live) return;
    const controller = new AbortController(),
      signal = controller.signal;
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    async function refresh() {
      try {
        const cams = (await media.enumerateDevices()).filter(
          (d) => d.kind === "videoinput",
        );
        if (signal.aborted) return;
        list(cams);
        setAvailability(
          cams.length
            ? cams.length +
                " video input" +
                (cams.length === 1 ? "" : "s") +
                " listed"
            : "No camera listed",
        );
      } catch {
        if (!signal.aborted) setAvailability("Device list unavailable");
      }
    }
    void refresh();
    media.addEventListener?.("devicechange", refresh, { signal });
    void navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((p) => {
        if (signal.aborted) return;
        const sync = () => permit(p.state);
        sync();
        p.addEventListener(
          "change",
          () => {
            sync();
            if (p.state !== "granted")
              session.current?.stop(
                "Browser permission changed. Review camera access.",
              );
          },
          { signal },
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [live, active]);
  function start() {
    if (session.current || !canvas.current || !video.current) return;
    if (live && (!allowed || !consent)) return;
    setError("");
    setStats(undefined);
    agree(false);
    setStatus("Preparing");
    const handle = new CameraSession({
      live,
      consent,
      pattern,
      width,
      height,
      device,
      rate,
      video: video.current,
      canvas: canvas.current,
      region: () => current.current,
      status: setStatus,
      stats: setStats,
      end(reason) {
        session.current = null;
        setStats(undefined);
        setStatus("Ready");
        setError(reason);
      },
    });
    session.current = handle;
    void handle.start();
  }
  function source(next: boolean) {
    if (active) return;
    choose(next);
    agree(false);
    setError("");
    setDevice("");
    permit("Not requested");
    list([]);
    setAvailability("Not checked");
  }
  return (
    <div className={"rw-studio" + (present ? " rw-present" : "")}>
      <div className="rw-title">
        <div>
          <h1>Aegis Rewind</h1>
          <p>Align your workspace and check the light before a session.</p>
        </div>
        <button
          aria-pressed={present}
          onClick={() => {
            setPresent(!present);
            window.scrollTo(0, 0);
          }}
        >
          <MonitorPlay />
          {present ? "Exit presentation" : "Present"}
        </button>
      </div>
      <div className="rw-control">
        <strong role="status">
          <span className={live ? "rw-live" : ""}>
            {live ? "Camera" : "Synthetic"}
          </span>
          {status}
        </strong>
        <button
          className={active ? "rw-stop" : "rw-start"}
          disabled={!active && live && !allowed}
          onClick={(e) => {
            if (!active && e.detail > 1) return;
            if (active) {
              session.current?.stop();
              return;
            }
            if (live && !consent) {
              setError(
                "Select the consent checkbox for this camera session first.",
              );
              document.getElementById("camera-consent")?.focus();
              return;
            }
            start();
          }}
        >
          {active ? <Square /> : <Play />}
          {active
            ? live
              ? "Stop Camera"
              : "Stop demo"
            : live
              ? "Start Camera"
              : "Start demo"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="rw-layout">
        <div className="rw-left">
          <section className="rw-panel rw-preview">
            <div className="rw-tools">
              <h2>
                <Scan />
                Preview
              </h2>
              <button aria-pressed={grid} onClick={() => setGrid(!grid)}>
                <Grid3X3 />
                Grid
              </button>
              <button aria-pressed={mirror} onClick={() => setMirror(!mirror)}>
                <FlipHorizontal />
                Mirror
              </button>
            </div>
            <div className="rw-well">
              <div
                className="rw-image"
                style={{
                  aspectRatio: w + "/" + h,
                  width: "min(100%, " + (w / h) * (present ? 65 : 53) + "vh)",
                }}
              >
                <video
                  muted
                  playsInline
                  ref={video}
                  hidden={!live || !stats}
                  style={{ transform: mirror ? "scaleX(-1)" : "" }}
                  aria-label="Live local camera preview"
                />
                <canvas
                  ref={canvas}
                  hidden={live}
                  style={{ transform: mirror ? "scaleX(-1)" : "" }}
                  aria-label={"Synthetic pattern · " + pattern}
                />
                {live && !stats ? (
                  <div className="rw-off">
                    <CameraOff />
                    {active ? "Waiting for video" : "Camera off"}
                  </div>
                ) : (
                  <>
                    <div
                      className={"rw-region" + (grid ? " rw-grid" : "")}
                      style={{
                        left: view.x + "%",
                        top: view.y + "%",
                        width: view.w + "%",
                        height: view.h + "%",
                      }}
                    />
                    <small className="rw-tag">
                      {live ? "Live camera" : "Synthetic · " + pattern}
                    </small>
                  </>
                )}
              </div>
            </div>
            <div className="rw-readout">
              <span>{stats || !live ? w + " × " + h : "No video"}</span>
              <span>{stats ? Math.floor(stats.seconds) + " s" : "Idle"}</span>
              <span>Audio off</span>
            </div>
          </section>
          <section className="rw-panel">
            <div className="rw-tools">
              <h2>Region of interest</h2>
              <button onClick={() => adjust(initialRegion)}>
                <RefreshCw />
                Reset region
              </button>
            </div>
            <p>
              {crop.w} × {crop.h} px at ({crop.x}, {crop.y}) ·{" "}
              {live && !stats ? "Requested size" : "Source coordinates"}
              {mirror ? " · Preview mirrored" : ""}
            </p>
            <div className="rw-sliders">
              {(
                [
                  ["w", "Width"],
                  ["h", "Height"],
                  ["x", "Left"],
                  ["y", "Top"],
                ] as const
              ).map(([k, label]) => (
                <label key={k}>
                  {label} · {region[k]}%
                  <input
                    type="range"
                    min={k === "w" || k === "h" ? 10 : 0}
                    max={
                      k === "x"
                        ? 100 - region.w
                        : k === "y"
                          ? 100 - region.h
                          : 100
                    }
                    value={region[k]}
                    onChange={(e) => {
                      const r = { ...region, [k]: Number(e.target.value) };
                      adjust({
                        ...r,
                        x: Math.min(r.x, 100 - r.w),
                        y: Math.min(r.y, 100 - r.h),
                      });
                    }}
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
        <div className="rw-right">
          <section className="rw-panel">
            <h2>Video source</h2>
            <div className="rw-pair">
              <button
                disabled={active}
                aria-pressed={!live}
                onClick={() => source(false)}
              >
                <Shapes />
                Synthetic
              </button>
              <button
                disabled={active}
                aria-pressed={live}
                onClick={() => source(true)}
              >
                <Camera />
                Camera
              </button>
            </div>
            {live ? (
              <>
                <label>
                  Camera device
                  <select
                    disabled={active}
                    value={device}
                    onChange={(e) => {
                      setDevice(e.target.value);
                      agree(false);
                    }}
                  >
                    <option value="">Browser default</option>
                    {devices
                      .filter((d) => d.deviceId)
                      .map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || "Camera " + (i + 1)}
                        </option>
                      ))}
                  </select>
                </label>
                <p>
                  {availability} · Browser permission · {permission}
                </p>
              </>
            ) : (
              <label>
                Test pattern
                <select
                  disabled={active}
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value as Pattern)}
                >
                  {patterns.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="rw-pair">
              <label>
                Resolution
                <select
                  disabled={active}
                  value={width}
                  onChange={(e) => {
                    size(+e.target.value);
                    agree(false);
                  }}
                >
                  <option value={1280}>1280 × 720</option>
                  <option value={640}>640 × 480</option>
                </select>
              </label>
              <label>
                Processing
                <select
                  disabled={active}
                  value={rate}
                  onChange={(e) => setRate(+e.target.value)}
                >
                  {[5, 10, 15].map((n) => (
                    <option value={n} key={n}>
                      {n} fps
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {live && !allowed ? (
              <p role="alert">
                Camera preview requires operator or administrator access and
                consent permissions.
              </p>
            ) : live && !active ? (
              <label className="rw-consent">
                <input
                  id="camera-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => {
                    agree(e.target.checked);
                    setError("");
                  }}
                />
                I consent to local camera preview and scene checks for up to two
                minutes. Browser permission is separate.
              </label>
            ) : null}
          </section>
          <section className="rw-panel rw-privacy">
            <h2>
              <ShieldCheck />
              Local only
            </h2>
            <p>
              {live
                ? "Keep private items out of view. Leaving or hiding the page stops the camera."
                : "Generated shapes only. Your camera stays off."}{" "}
              No audio, recording or image uploads.
            </p>
          </section>
          <Metrics data={stats} />
        </div>
      </div>
    </div>
  );
}
