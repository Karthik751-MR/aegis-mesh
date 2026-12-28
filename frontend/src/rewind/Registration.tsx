import { useState } from "react";
import { Tags } from "lucide-react";
import { freshness } from "./quality";
import { objects, seen, type Snapshot } from "./spatial";

export type Registration = {
  name: string;
  source:
    | "User confirmed"
    | "Synthetic fixture"
    | "Confirmed suggestion"
    | "Edited suggestion";
  category?: string;
};
export type Names = Partial<Record<number, Registration>>;
const fixtures = [
  "Calculator",
  "Mouse",
  "Notebook",
  "Charger",
  "Pen box",
  "USB adapter",
];
export function eligible(s: Snapshot, id: number, now: number) {
  const hits = objects(s).filter((o) => o.id === id && seen(o));
  return (
    s.evidence?.level === "Reliable" &&
    s.evidence.frame === s.frame &&
    now >= s.time &&
    now - s.time < freshness &&
    hits.length === 1 &&
    hits[0].state === "Stable"
  );
}
export function validName(value: string, names: Names, id: number) {
  const name = value.normalize("NFKC").trim().replace(/ +/g, " ");
  if (!name || name.length > 64 || /[\p{Cc}\p{Cf}]/u.test(name)) return;
  if (
    Object.entries(names).some(
      ([key, v]) =>
        Number(key) !== id && v?.name.toLowerCase() === name.toLowerCase(),
    )
  )
    return;
  return name;
}
export function RegistrationPanel({
  s,
  names,
  setNames,
  live,
}: {
  s: Snapshot;
  names: Names;
  setNames: (n: Names) => void;
  live: boolean;
}) {
  const [selected, select] = useState<number | undefined>(),
    [draft, edit] = useState(""),
    [message, notify] = useState("");
  const ids = Array.from(
    new Set([
      ...objects(s).map((o) => o.id),
      ...(selected === undefined ? [] : [selected]),
      ...Object.keys(names).map(Number),
    ]),
  ).sort((a, b) => a - b);
  const id = selected ?? ids[0];
  const current = names[id];
  const ready = eligible(s, id, performance.now());
  function save() {
    const name = validName(draft, names, id);
    if (!eligible(s, id, performance.now()))
      return notify("Wait for a unique, stable marker.");
    if (!name) return notify("Use a unique name of 1 to 64 characters.");
    setNames({ ...names, [id]: { name, source: "User confirmed" } });
    edit("");
    notify("Name confirmed for #" + id + ".");
  }
  return (
    <details className="rw-panel registration">
      <summary>
        <Tags aria-hidden="true" /> Object names · {Object.keys(names).length}{" "}
        registered
      </summary>
      <p>
        Session only · A marker can change objects. Check each association.
        Vision model suggestions are unavailable.
      </p>
      {ids.length > 0 && (
        <>
          <div className="rw-pair">
            <label>
              Marker identity
              <select
                value={id}
                onChange={(e) => {
                  select(+e.target.value);
                  edit("");
                  notify("");
                }}
              >
                {ids.map((i) => (
                  <option key={i} value={i}>
                    #{i}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Object name
              <input
                value={draft}
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                onChange={(e) => {
                  select(id);
                  edit(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) save();
                }}
              />
            </label>
          </div>
          <p>
            {current?.name ?? "Unnamed"} · {current?.source ?? "Unknown"}
          </p>
          {!ready && (
            <p>Registration paused. Check visibility and duplicate IDs.</p>
          )}
          <div className="rw-tools">
            <button disabled={!ready} onClick={save}>
              {current ? "Rename object" : "Register object"}
            </button>
            {current && (
              <button
                onClick={() => {
                  const next = { ...names };
                  delete next[id];
                  setNames(next);
                  edit("");
                  notify("Registration removed.");
                }}
              >
                Remove name
              </button>
            )}
            {!live && (
              <button
                disabled={!ready}
                onClick={() => {
                  const next = { ...names };
                  fixtures.forEach((name, i) => {
                    if (
                      !next[i] &&
                      eligible(s, i, performance.now()) &&
                      validName(name, next, i)
                    )
                      next[i] = { name, source: "Synthetic fixture" };
                  });
                  setNames(next);
                  notify("Added available fixture names to unnamed markers.");
                }}
              >
                Use demo names
              </button>
            )}
          </div>
        </>
      )}
      {Object.keys(names).length > 0 && (
        <>
          <ul>
            {Object.entries(names).map(([key, v]) => (
              <li key={key}>
                #{key} · {v?.name} · {v?.source}
              </li>
            ))}
          </ul>
          <button
            onClick={() => {
              setNames({});
              edit("");
              notify("Names cleared.");
            }}
          >
            Clear all names
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
