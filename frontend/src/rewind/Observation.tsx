import { useState } from "react";
import { Activity, ClipboardCheck } from "lucide-react";
import { objects, seen, type Snapshot, type Reference } from "./spatial";
import { workspaceReport, visibilityHint } from "./quality";
import { defaults, type Effects } from "./effects";
export function Observation({
  s,
  reference,
  live,
}: {
  s: Snapshot;
  reference?: Reference;
  live: boolean;
}) {
  const q = s.evidence!;
  const hint = visibilityHint(s, reference);
  const report = reference
    ? workspaceReport(s, reference, performance.now())
    : [];
  const held = report.some(
    (r) =>
      ![
        "Displaced",
        "Incorrect orientation",
        "Displaced and rotated",
        "Correct position",
        "Unexpected marker",
      ].includes(r.status),
  );
  const level =
    (hint || held) && q.level === "Reliable" ? "Uncertain" : q.level;
  const confirmed =
    reference &&
    s.plane &&
    level === "Reliable" &&
    !held &&
    report.every((r) => r.status === "Correct position");
  const { low, high, edges, clip, flat, motion } = q.signal;
  const list = objects(s).filter(seen);
  return (
    <section className="rw-panel observation">
      <h2>
        <Activity />
        Observation quality
      </h2>
      <div className="rw-tools">
        <strong>{level}</strong>
        <span>
          {live ? "Camera" : "Synthetic"} ·{" "}
          {s.plane
            ? "Four anchors detected"
            : s.calibrated
              ? "Calibration unavailable"
              : "Image only"}
        </span>
      </div>
      <p>
        {confirmed
          ? "Observed match · all reference markers verified in this view."
          : held || hint || !q.ready
            ? "Comparison paused · insufficient evidence."
            : q.level === "Degraded"
              ? "Low contrast · comparison paused."
              : reference
                ? "Fresh comparison below."
                : "Ready to remember arrangement."}
      </p>
      {(hint || q.issues.length > 0 || held) && (
        <div className="observe-help">
          <strong>Improve the view</strong>
          {hint && q.issues[0] && hint !== q.issues[0] && <p>{q.issues[0]}</p>}
          <p>
            {hint ??
              q.issues[0] ??
              "Near a tolerance boundary. Wait for a clearer observation."}
          </p>
        </div>
      )}
      <details>
        <summary>Setup and measurements</summary>
        <ul>
          <li>{live ? "Camera" : "Synthetic source"} delivering pixels</li>
          <li>
            {s.plane
              ? "Workspace visible"
              : s.calibrated
                ? "Check anchors"
                : "Image mode · keep the camera fixed"}
          </li>
          <li>
            Lighting ·{" "}
            {high < 36 || high - low < 12 || q.signal.adjusted
              ? "Check exposure"
              : "Usable range"}
          </li>
          <li>
            Stable {list.filter((o) => o.state === "Stable").length} of{" "}
            {list.length} visible ·{" "}
            {q.ready && !hint && !q.signal.adjusted
              ? "Ready to remember"
              : "Wait before saving"}
          </li>
        </ul>
        <p>
          Recognition {q.fps.toFixed(1)} fps · Last reliable sample{" "}
          {hint || q.last === undefined
            ? "unavailable"
            : Math.round((s.time - q.last) / 100) / 10 + " s ago"}
        </p>
        <p>
          Luma P1–P99 {low}–{high} / 255 · bright samples{" "}
          {(clip * 100).toFixed(1)}% · {flat} of 48 low-contrast tiles ·
          {q.signal.saturated} entirely bright tiles · strongest edge {edges} ·
          mean change {motion.toFixed(1)}
        </p>
        <p>
          Flat white backgrounds also clip. These readings cannot prove glare,
          motion blur or object removal. Keep marker faces level with the
          anchors. Raised pieces can distort the comparison.
        </p>
        {q.issues.slice(hint ? 0 : 1).map((v) => (
          <p key={v}>{v}</p>
        ))}
      </details>
    </section>
  );
}
const controls: [keyof Effects, string, number, number, string][] = [
  ["brightness", "Brightness", 0, 150, "%"],
  ["glare", "Local glare", 0, 15, "%"],
  ["blur", "Blur", 0, 10, " px"],
  ["noise", "Noise", 0, 12, ""],
  ["shift", "Camera shift", -10, 10, "%"],
  ["zoom", "Scene scale", 50, 110, "%"],
];
export function Disturbances({
  effects = defaults,
  update,
}: {
  effects?: Effects;
  update: (v: Effects) => void;
}) {
  return (
    <details>
      <summary>Combine visual disturbances</summary>
      <div className="rw-sliders">
        {controls.map(([key, title, min, max, unit]) => (
          <label key={key}>
            {title} · {effects[key]}
            {unit}
            <input
              type="range"
              min={min}
              max={max}
              value={effects[key]}
              onChange={(e) => update({ ...effects, [key]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <button onClick={() => update(defaults)}>Restore image quality</button>
    </details>
  );
}
const steps = [
  "Print at 100% and check the 42 mm squares",
  "Clear private items and use diffuse light",
  "Position the camera above the flat work area",
  "Place anchors 46–49 clockwise from top left",
  "With fresh permission, verify six distinct IDs",
  "Remember the stable arrangement",
  "Check one displacement",
  "Exchange two objects and check both IDs",
  "Rotate one object and inspect the angle",
  "Cover a marker briefly and verify uncertainty",
  "Shift the camera and wait for fresh calibration",
  "Vary lighting and check for a safe pause",
  "Cover one anchor and check calibration stops",
  "Show a duplicate ID and check ambiguity",
  "Restore the exact setup and check a fresh match",
  "Stop Camera and verify the camera indicator clears",
];
export function Acceptance() {
  const [answers, set] = useState<Record<string, string>>({});
  return (
    <details className="rw-panel acceptance">
      <summary>
        <ClipboardCheck />
        Physical acceptance · manual checklist
      </summary>
      <p>
        Manual observations only. This checklist cannot start a camera. Obtain
        fresh permission for each session. Results stay in this page until reset
        or exit. A single preview lasts at most two minutes. Repeat setup and
        reference capture after a stop.
      </p>
      <div className="marker-list">
        {steps.map((step, i) => (
          <label key={step}>
            {i + 1}. {step}
            <select
              value={answers[step] ?? "Unverified"}
              onChange={(e) => set({ ...answers, [step]: e.target.value })}
            >
              {["Unverified", "Pass", "Fail"].map((choice) => (
                <option key={choice}>{choice}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p>
        {steps.filter((s) => answers[s] === "Pass").length} passed ·{" "}
        {steps.filter((s) => answers[s] === "Fail").length} failed ·{" "}
        {steps.filter((s) => !answers[s] || answers[s] === "Unverified").length}{" "}
        unverified
      </p>
      <button onClick={() => set({})}>Reset manual results</button>
    </details>
  );
}
