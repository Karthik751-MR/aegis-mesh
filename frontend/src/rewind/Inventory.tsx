import type { Names } from "./Registration";
import { workspaceReport } from "./quality";
import {
  anchors,
  objects,
  seen,
  type Snapshot,
  type Reference,
  type Point,
} from "./spatial";
import { Crosshair, Printer } from "lucide-react";
export const tabs = [
  "Camera preparation",
  "Object tracking",
  "Reference arrangement",
  "State comparison",
  "Marker setup",
];
export function Setup() {
  return (
    <section className="rw-panel marker-setup">
      <h2>
        <Printer />
        Print your markers
      </h2>
      <p>
        Print A4 at 100%. Keep the white margins. Use 0–5 for six objects and
        6–17 to expand. Place 46, 47, 48 and 49 clockwise from the top left on a
        flat surface. Keep them fixed.
      </p>
      <a href="/markers/rewind.pdf" download>
        Download A4 set and calibration layout (PDF)
      </a>
      <details>
        <summary>Individual vector files · 48 mm squares</summary>
        <div className="marker-tabs">
          {[...Array.from({ length: 18 }, (_, i) => i), ...anchors].map(
            (id) => (
              <a key={id} download href={"/markers/" + id + ".svg"}>
                <img alt="" width="64" src={"/markers/" + id + ".svg"} />
                SVG {id}
              </a>
            ),
          )}
        </div>
      </details>
    </section>
  );
}
export function Overlay({
  s,
  mirror,
  reference,
}: {
  s: Snapshot;
  mirror: boolean;
  reference?: Reference;
}) {
  const report = reference
    ? workspaceReport(s, reference, performance.now())
    : [];
  const x = (p: Point) => (mirror ? s.width - p.x : p.x);
  const coords = (p: Point) => x(p) + "," + p.y;
  const pixel = (p: Point) => ({ x: p.x * s.width, y: p.y * s.height });
  const factor = s.width / 640;
  return (
    <svg
      className="marker-overlay"
      aria-hidden="true"
      viewBox={"0 0 " + s.width + " " + s.height}
      fill="none"
      strokeWidth={2 * factor}
    >
      <defs>
        <marker
          id="direction"
          markerWidth="5"
          markerHeight="5"
          refX="4"
          refY="2.5"
          orient="auto"
        >
          <path fill="#eb2759" d="M0 0L5 2.5L0 5Z" />
        </marker>
      </defs>
      {s.plane && (
        <polygon
          points={s.plane.points.map((p) => coords(pixel(p))).join(" ")}
          stroke="#006da4"
          strokeDasharray="6 4"
        />
      )}
      {reference &&
        (!reference.calibrated || s.plane) &&
        reference.objects.map((r) => {
          const p = pixel(s.plane ? s.plane.back(r) : r),
            actual =
              report.some(
                (row) => row.id === r.id && row.status.startsWith("Displaced"),
              ) && s.rows.find((o) => o.id === r.id && o.state === "Stable");
          return (
            <g key={r.id} stroke="#a64c00">
              <circle
                cx={x(p)}
                cy={p.y}
                r={13 * factor}
                strokeDasharray="4 2"
              />
              {!s.rows.some((o) => o.id === r.id && seen(o)) && (
                <circle
                  cx={x(p)}
                  cy={p.y}
                  r={25 * factor}
                  stroke="#b53f00"
                  strokeWidth={3 * factor}
                  strokeDasharray="6 4"
                />
              )}
              {actual &&
                Math.hypot(actual.center.x - p.x, actual.center.y - p.y) >
                  10 * factor && (
                  <line
                    x1={x(p)}
                    y1={p.y}
                    x2={x(actual.center)}
                    y2={actual.center.y}
                  />
                )}
            </g>
          );
        })}
      {s.rows.filter(seen).map((o, i) => {
        const { id, state } = o;
        const { center, corners } = o.overlay ?? o;
        const [a, b] = corners;
        return (
          <g key={i}>
            <polygon
              points={corners.map(coords).join(" ")}
              stroke={state === "Stable" ? "#00b5a2" : "#f38319"}
            />
            <circle
              cx={x(center)}
              cy={center.y}
              r={3 * factor}
              fill="white"
              stroke="#063858"
            />
            <line
              x1={x(center)}
              y1={center.y}
              x2={(x(a) + x(b)) / 2}
              y2={(a.y + b.y) / 2}
              stroke="#eb2759"
              markerEnd="url(#direction)"
            />
            <text
              x={Math.max(
                34 * factor,
                Math.min(s.width - 34 * factor, x(center)),
              )}
              y={Math.min(s.height - 4 * factor, center.y + 20 * factor)}
              textAnchor="middle"
              fill="white"
              stroke="#071425"
              strokeWidth={4 * factor}
              paintOrder="stroke"
              style={{
                fontSize: "calc(" + factor + "px * var(--marker-label, 16))",
              }}
              fontWeight="bold"
            >
              {id} {state === "Stable" ? "✓" : state === "Moving" ? "↗" : "?"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
export function Inventory({
  s,
  reference,
  names,
}: {
  s: Snapshot;
  reference?: Reference;
  names: Names;
}) {
  const list = objects(s),
    current = list.filter(seen),
    report =
      reference && s.evidence
        ? workspaceReport(s, reference, performance.now())
        : [];
  const total = (word: string) =>
    report.filter((r) => r.status.toLowerCase().includes(word)).length;
  return (
    <section className="rw-panel">
      <h2>
        <Crosshair />
        Observed objects
      </h2>
      <p>
        {s.calibrated
          ? s.plane
            ? "Calibrated plane · anchor centers define the workspace"
            : "Calibration unavailable · show all four anchors in order"
          : "Image coordinates only · moving the camera changes the result"}
      </p>
      <p>
        {current.length} sightings ·{" "}
        {current.filter((r) => r.state === "Stable").length} stable ·{" "}
        {current.filter((r) => r.state !== "Stable").length} unsettled or
        ambiguous
      </p>
      {reference && (
        <>
          <h2>Compared with reference {reference.revision}</h2>
          <p>
            {total("correct position")} correct · {total("displaced")} displaced
            · {total("orientation") + total("rotated")} rotated ·{" "}
            {total("unobserved") + total("missing")} unobserved ·{" "}
            {total("uncertain") +
              total("duplicate") +
              total("unavailable") +
              total("unreliable") +
              total("movement") +
              total("insufficient")}{" "}
            uncertain. Movement and rotation may overlap.
          </p>
          <div className="marker-list">
            {report.map((r) => (
              <div key={r.id}>
                <strong>
                  {names[r.id]
                    ? names[r.id]?.name + " — " + r.status + " (#" + r.id + ")"
                    : "#" + r.id + " · " + r.status}
                </strong>
                {r.displacement !== undefined && (
                  <small>
                    Δ {(100 * r.displacement).toFixed(1)}% ·{" "}
                    {r.rotation.toFixed(1)}°{" "}
                    {r.peer !== undefined && " · Exchange with #" + r.peer}
                  </small>
                )}
              </div>
            ))}
          </div>
        </>
      )}
      <div className="marker-list">
        {list.map((r, i) => (
          <div key={i}>
            <strong>
              {names[r.id]?.name} #{r.id} · {r.state}
            </strong>
            {names[r.id] && <small>{names[r.id]?.source}</small>}
            {seen(r) && (
              <small>
                {s.calibrated && !s.plane ? "Image" : "Position"} (
                {r.x.toFixed(3)}, {r.y.toFixed(3)}) · {r.angle.toFixed(1)}° ·{" "}
                {Math.round(r.width)} × {Math.round(r.height)} px · side ratio{" "}
                {r.ratio.toFixed(2)}
              </small>
            )}
          </div>
        ))}
      </div>
      <p>
        ✓ stable · ↗ moving · ? unsettled. Arrows point toward the top edge.
        Dashed circles mark remembered positions. A gap in sight does not prove
        removal.
      </p>
    </section>
  );
}
