import { Inspector, StartPhotos, four } from "./Inspector";
import {
  original,
  usable,
  type RegistrationRevision,
  type ScenePhotos,
} from "./identity";
import { RegistrationPanel, type Names } from "./Registration";
import { Acceptance, Observation, Disturbances } from "./Observation";
import { paint, defaults } from "./effects";
import { freshness, visibilityHint } from "./quality";
import { VisionSession, type Demo } from "./vision";
import { remember, type Reference, type Snapshot } from "./spatial";
import { changes, drawScene, type Change } from "./scene";
import { Inventory, Overlay, Setup, tabs } from "./Inventory";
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
  const [tab, selectTab] = useState(0),
    tracking = tab >= 1 && tab <= 3;
  const [calibrated, calibrate] = useState(true),
    [windowSize, setWindow] = useState(3);
  const canIdentify =
    user.roles.includes("administrator") &&
    user.permissions.includes("ai.benchmark") &&
    user.permissions.includes("ai.generate");
  const [model, setModel] = useState(four);
  const [paused, pause] = useState<number[]>([]);
  const [history, record] = useState<RegistrationRevision[]>([]);
  function clearIdentity() {
    setNames({});
    pause([]);
    record([]);
  }
  const [names, setNames] = useState<Names>({});
  const [snapshot, observe] = useState<Snapshot>(),
    [reference, save] = useState<Reference>();
  const [tolerance, setTolerance] = useState(4),
    [degrees, setDegrees] = useState(15);
  const [demo, setDemo] = useState<Demo>({
    count: 6,
    change: "Original",
    selected: 0,
  });
  const settings = useRef(demo),
    vision = useRef<VisionSession | null>(null),
    revision = useRef(0);
  const dimensions = useRef("");
  const walkthrough = useRef<{ step: number; since: number } | null>(null);
  const [stage, showStage] = useState("");
  function cancelDemo() {
    walkthrough.current = null;
    showStage("");
  }
  function edit(delta: Partial<Demo>, automatic = false) {
    if (!automatic) cancelDemo();

    settings.current = { ...settings.current, ...delta };
    setDemo(settings.current);
    observe(undefined);
  }
  function restore() {
    const photos = demo.photos;
    if (photos) {
      pause((prev) =>
        Array.from(
          new Set([
            ...prev,
            ...original.filter((i) => photos.slots[i] !== i && names[i]),
          ]),
        ),
      );
      edit({
        change: "Original",
        effects: undefined,
        photos: {
          ...photos,
          slots: original,
          images: photos.originals,
          revision: photos.revision + 1,
        },
      });
    } else edit({ change: "Original", effects: undefined });
  }
  function clear() {
    clearIdentity();
    cancelDemo();
    vision.current?.reset();
    save(undefined);
    observe(undefined);
  }
  function navigate(i: number) {
    const next = i >= 1 && i <= 3;
    if (next !== tracking || i === 4) {
      session.current?.stop();
      agree(false);
      adjust(next ? { x: 0, y: 0, w: 100, h: 100 } : initialRegion);
    }
    selectTab(i);
    setError("");
  }
  const candidate =
    snapshot?.evidence?.level === "Reliable" &&
    !visibilityHint(snapshot, reference) &&
    remember(snapshot, 1, tolerance / 100, degrees);
  const active = status !== "Ready";
  const view = displayRegion(region, mirror);
  const w = stats?.width ?? width,
    h = stats?.height ?? height;
  const crop = pixels(region, w, h);
  function adjust(r: Region) {
    clear();
    current.current = r;
    setRegion(r);
  }
  useEffect(() => () => session.current?.stop(), []);
  useEffect(() => {
    if (live && !allowed && session.current)
      session.current.stop("Camera access is no longer authorized.");
  }, [allowed, live]);
  useEffect(() => {
    if (demo.photos && !canIdentify)
      session.current?.stop("Photo access is no longer authorized.");
  }, [canIdentify, demo.photos]);
  useEffect(() => {
    if (!live && !active && canvas.current) {
      if (tracking) {
        canvas.current.width = width;
        canvas.current.height = height;
        paint(canvas.current, demo, drawScene);
      } else
        new SyntheticFrameSource(canvas.current, pattern, width, height).latest(
          0,
        );
    }
  }, [live, active, pattern, width, height, tracking, demo]);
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
  function stepDemo(s: Snapshot) {
    const playback = walkthrough.current;
    if (!playback || !s.evidence) return false;
    if (playback.step === 0 && s.evidence.level === "Reliable") {
      const initial = remember(s, 1, tolerance / 100, degrees);
      if (!initial) return false;
      revision.current = 1;
      save(initial);
      showStage("1 of 4 · Stable synthetic arrangement remembered");
    } else if (!playback.step || s.time - playback.since < 2100) return false;
    else if (playback.step === 1) {
      edit({ change: "Move" }, true);
      showStage("2 of 4 · Check the displacement");
    } else if (playback.step === 2) {
      edit({ effects: { ...defaults, glare: 9 } }, true);
      showStage("3 of 4 · Check visibility under local glare");
    } else if (playback.step === 3) {
      edit({ effects: undefined }, true);
      showStage("4 of 4 · Light restored. Wait for fresh measurements.");
    } else {
      cancelDemo();
      return false;
    }
    playback.since = s.time;
    playback.step++;
    return playback.step > 1;
  }
  function start(preset = false) {
    if (session.current || !canvas.current || !video.current) return;
    if (live && (!allowed || !consent)) return;
    setError("");
    setStats(undefined);
    agree(false);
    if (preset) {
      if (live || !tracking || reference) return;
      adjust({ x: 0, y: 0, w: 100, h: 100 });
      edit({ change: "Original", count: 6, selected: 0, effects: undefined });
      walkthrough.current = { step: 0, since: 0 };
      showStage("Waiting for stable generated markers");
    }
    setStatus("Preparing");
    vision.current = tracking
      ? new VisionSession(
          calibrated,
          windowSize,
          (s) => {
            if (s) {
              const key = s.width + "x" + s.height;
              if (key !== dimensions.current) save(undefined);
              dimensions.current = key;
              if (stepDemo(s)) return;
            }
            observe(s);
          },
          () => settings.current,
        )
      : null;
    const handle = new CameraSession({
      vision: vision.current ?? undefined,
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
        cancelDemo();
        clearIdentity();
        setModel(four);
        if (settings.current.photos)
          edit({ photos: undefined, change: "Original", effects: undefined });
        session.current = null;
        vision.current = null;
        save(undefined);
        revision.current = 0;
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
      <div className="marker-tabs" role="group" aria-label="Rewind views">
        {tabs.map((name, i) => (
          <button
            key={name}
            aria-pressed={tab === i}
            onClick={() => navigate(i)}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === 4 && <Setup />}
      <div className="rw-control" hidden={tab === 4}>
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
      {tracking && stage && <p role="status">{stage}</p>}
      <div className="rw-layout" hidden={tab === 4}>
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
                  aria-label={
                    tracking
                      ? "Synthetic markers · " + demo.change
                      : "Synthetic pattern · " + pattern
                  }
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
                    {tracking && snapshot && (
                      <Overlay
                        s={snapshot}
                        mirror={mirror}
                        reference={reference}
                      />
                    )}
                    <small className="rw-tag" hidden={tracking}>
                      {live
                        ? "Live camera"
                        : "Synthetic · " + (tracking ? demo.change : pattern)}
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
          {tracking && snapshot && (
            <>
              <Observation s={snapshot} reference={reference} live={live} />
              {demo.photos && !live && canIdentify ? (
                <Inspector
                  key={
                    demo.photos.revision +
                    "-" +
                    demo.selected +
                    "-" +
                    demo.change
                  }
                  s={snapshot}
                  id={demo.selected}
                  names={names}
                  photos={demo.photos}
                  model={model}
                  setModel={setModel}
                  history={history}
                  paused={paused.includes(demo.selected)}
                  select={(selected) => edit({ selected })}
                  hold={() =>
                    pause((prev) =>
                      Array.from(new Set([...prev, demo.selected])),
                    )
                  }
                  replace={(photos) => {
                    if (names[demo.selected])
                      pause((prev) =>
                        Array.from(new Set([...prev, demo.selected])),
                      );
                    edit({ photos });
                  }}
                  commit={(value) => {
                    const id = demo.selected,
                      next = { ...names };
                    if (value) next[id] = value;
                    else delete next[id];
                    setNames(next);
                    record((prev) =>
                      [
                        {
                          id,
                          name: value?.name ?? names[id]?.name ?? "",
                          source: value?.source ?? "Removed",
                        },
                        ...prev,
                      ].slice(0, 20),
                    );
                    pause((prev) => prev.filter((item) => item !== id));
                  }}
                />
              ) : (
                <RegistrationPanel
                  s={snapshot}
                  names={names}
                  setNames={setNames}
                  live={live}
                />
              )}
              <Inventory
                s={snapshot}
                reference={reference}
                names={
                  demo.photos
                    ? snapshot.evidence?.level === "Reliable"
                      ? usable(names, paused)
                      : {}
                    : names
                }
              />
            </>
          )}
          <section className="rw-panel">
            <div className="rw-tools">
              <h2>Region of interest</h2>
              <button
                onClick={() =>
                  adjust(
                    tracking ? { x: 0, y: 0, w: 100, h: 100 } : initialRegion,
                  )
                }
              >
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
          {tracking && (
            <section className="rw-panel">
              <h2>{tabs[tab]}</h2>
              <p>
                {live
                  ? active
                    ? "Camera · local marker analysis."
                    : "Live input requires a new marker session."
                  : "Generated ArUco pixels · no webcam."}{" "}
                {snapshot
                  ? snapshot.calibrated
                    ? snapshot.plane
                      ? "Plane calibrated"
                      : "Calibration unavailable"
                    : "Image only"
                  : active
                    ? "Waiting for observations"
                    : "Choose a source below, then start."}
              </p>
              {!live && (
                <>
                  {!active && canIdentify && (
                    <StartPhotos
                      begin={(photos: ScenePhotos) => {
                        adjust({ x: 0, y: 0, w: 100, h: 100 });
                        edit({
                          photos,
                          change: "Original",
                          count: 6,
                          selected: 0,
                          effects: undefined,
                        });
                        start();
                      }}
                    />
                  )}
                  {!active && (
                    <button onClick={() => start(true)}>
                      Start reliability demo &amp; remember
                    </button>
                  )}
                  <div className="rw-pair">
                    <label>
                      Objects
                      <select
                        disabled={active}
                        value={demo.count}
                        onChange={(e) =>
                          edit({
                            count: +e.target.value,
                            selected: 0,
                            change: "Original",
                          })
                        }
                      >
                        {[6, 12, 16].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Target ID
                      <select
                        value={demo.selected}
                        onChange={(e) => edit({ selected: +e.target.value })}
                      >
                        {Array.from({ length: demo.count }, (_, i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Demo change
                    <select
                      value={demo.change}
                      onChange={(e) =>
                        edit({ change: e.target.value as Change })
                      }
                    >
                      {changes.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <Disturbances
                    effects={demo.effects}
                    update={(effects) => edit({ effects })}
                  />
                  <button onClick={() => restore()}>Restore scene</button>
                </>
              )}
              {tab === 1 && (
                <>
                  <label>
                    Coordinates
                    <select
                      disabled={active}
                      value={calibrated ? "plane" : "image"}
                      onChange={(e) => {
                        calibrate(e.target.value === "plane");
                        agree(false);
                      }}
                    >
                      <option value="plane">Four anchors</option>
                      <option value="image">Image only</option>
                    </select>
                  </label>
                  <label>
                    Stable after
                    <select
                      disabled={active}
                      value={windowSize}
                      onChange={(e) => setWindow(+e.target.value)}
                    >
                      {[3, 5, 8].map((n) => (
                        <option value={n} key={n}>
                          {n} frames
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {tab === 2 && (
                <p>
                  Distance uses fractions of workspace width and height. Near a
                  limit, comparison pauses. Choose limits before remembering or
                  replacing.
                </p>
              )}
              {tab === 2 && (
                <div className="rw-pair">
                  <label>
                    Distance
                    <select
                      value={tolerance}
                      onChange={(e) => setTolerance(+e.target.value)}
                    >
                      {[2, 4, 6, 10].map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Angle
                    <select
                      value={degrees}
                      onChange={(e) => setDegrees(+e.target.value)}
                    >
                      {[5, 10, 15, 30].map((n) => (
                        <option key={n} value={n}>
                          {n}°
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <p>
                Session only. Stopping or changing the region clears the
                reference. Wait for stable identities before saving.
              </p>
              <button
                disabled={!candidate}
                onClick={() => {
                  if (
                    candidate &&
                    snapshot &&
                    performance.now() - snapshot.time < freshness
                  ) {
                    cancelDemo();
                    save({ ...candidate, revision: ++revision.current });
                  }
                }}
              >
                {reference ? "Replace arrangement" : "Remember arrangement"}
              </button>
              {reference ? (
                <>
                  <details open={tab === 2}>
                    <summary>
                      Validated reference {reference.revision} ·{" "}
                      {reference.position * 100}% / {reference.angle}°
                    </summary>
                    {reference.objects.map((r) => (
                      <p key={r.id}>
                        {paused.includes(r.id)
                          ? "Review identity"
                          : names[r.id]?.name}{" "}
                        #{r.id} · {r.x.toFixed(3)}, {r.y.toFixed(3)} ·{" "}
                        {r.angle.toFixed(1)}°
                      </p>
                    ))}
                  </details>
                  <button
                    onClick={() => {
                      cancelDemo();
                      save(undefined);
                    }}
                  >
                    Clear reference
                  </button>
                </>
              ) : (
                tab === 3 && (
                  <p>Remember an arrangement to compare observations.</p>
                )
              )}
              <button
                onClick={() => {
                  clear();
                  edit({ change: "Original", selected: 0, effects: undefined });
                  adjust({ x: 0, y: 0, w: 100, h: 100 });
                }}
              >
                Reset workspace
              </button>
            </section>
          )}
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
            ) : tracking ? null : (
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
                I consent to local camera preview and{" "}
                {tracking
                  ? "marker analysis with session references"
                  : "scene checks"}{" "}
                for up to two minutes. Browser permission is separate.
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
          {!tracking && <Metrics data={stats} />}
        </div>
      </div>
      <div hidden={!tracking && tab !== 4}>
        <Acceptance />
      </div>{" "}
    </div>
  );
}
