import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { request, RequestError } from "../account";
import {
  compareIdentity,
  original,
  loadPhoto,
  photoUrl,
  type ScenePhotos,
  type RegistrationRevision,
} from "./identity";
import {
  eligible,
  validName,
  type Registration,
  type Names,
} from "./Registration";
import { objects, type Snapshot } from "./spatial";

export function StartPhotos({ begin }: { begin: (p: ScenePhotos) => void }) {
  const [status, set] = useState("");
  const active = useRef(false);
  useEffect(
    () => () => {
      active.current = false;
    },
    [],
  );
  async function start() {
    if (active.current) return;
    active.current = true;
    set("Loading photos…");
    try {
      const images = await Promise.all(original.map(loadPhoto));
      if (active.current)
        begin({ slots: original, images, originals: images, revision: 1 });
    } catch {
      if (active.current) set("Photos unavailable · retry");
    } finally {
      active.current = false;
    }
  }
  return (
    <button
      disabled={status === "Loading photos…"}
      onClick={() => void start()}
    >
      {status || "Start object demo"}
    </button>
  );
}
type Props = {
  model: string;
  setModel: (value: string) => void;
  s: Snapshot;
  id: number;
  names: Names;
  photos: ScenePhotos;
  history: RegistrationRevision[];
  paused: boolean;
  select: (i: number) => void;
  commit: (v?: Registration) => void;
  replace: (p: ScenePhotos) => void;
  hold: () => void;
};
const result = z.object({
  hypothesis: z
    .object({
      category: z.string().max(48),
      feature: z.string().max(140),
      status: z.enum(["suggested", "uncertain", "unknown"]),
    })
    .nullable(),
  elapsed_ms: z.number(),
  warm: z.boolean(),
  quality: z.string(),
  evidence: z.unknown(),
});
export const four = "qwen3-vl:4b-instruct-q4_K_M";
export function Inspector(props: Props) {
  const { s, id, names, paused, select, history } = props;
  const current = names[id],
    pose = objects(s).find((o) => o.id === id);
  const ready = eligible(s, id, performance.now());
  return (
    <section
      aria-label="Object inspector"
      className="rw-panel registration inspector"
    >
      <div className="rw-tools">
        <h2>Object inspector</h2>
        <label>
          Tracked marker
          <select value={id} onChange={(e) => select(+e.target.value)}>
            {original.map((i) => (
              <option key={i} value={i}>
                #{i} · {names[i]?.name ?? "Unnamed"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        <strong>{current?.name ?? "No confirmed identity"}</strong> ·{" "}
        {current?.source ?? "Session only"} · {pose?.state ?? "Not seen"} ·{" "}
        {s.evidence?.level}
        {pose && (
          <>
            {" "}
            · {Math.round(100 * pose.x)}%, {Math.round(100 * pose.y)}% ·{" "}
            {Math.round(pose.angle)}°
          </>
        )}
      </p>
      {paused && (
        <p className="review">
          Review identity · Name paused for guidance. Marker geometry remains
          independent.
        </p>
      )}
      <Analysis key={String(ready)} {...props} ready={ready} />
      {history.length > 0 && (
        <details>
          <summary>Session history · last {history.length}</summary>
          <ol>
            {history.map((r, i) => (
              <li key={i}>
                #{r.id} · {r.name} · {r.source}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
function Analysis({
  s,
  id,
  names,
  photos,
  paused,
  commit,
  replace,
  hold,
  ready,
  model,
  setModel,
}: Props & { ready: boolean }) {
  const [view, setView] = useState("plain"),
    [size, resize] = useState(100),
    [x, left] = useState(0),
    [y, top] = useState(0);
  const fixture = photos.slots[id],
    current = names[id],
    url = photoUrl(fixture, view, size, x, y);
  const [loaded, load] = useState(""),
    [response, show] = useState<z.infer<typeof result>>(),
    [name, edit] = useState(""),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false),
    [next, choose] = useState((fixture + 1) % 28);
  const pending = useRef<AbortController | null>(null),
    expiry = useRef(0),
    deadline = useRef(0),
    latest = useRef(s);
  useEffect(() => {
    latest.current = s;
  }, [s]);
  useEffect(
    () => () => {
      pending.current?.abort();
      clearTimeout(expiry.current);
    },
    [],
  );
  const h = response?.hypothesis,
    offered = h?.status === "suggested" && size >= 50;
  const verdict = h
    ? compareIdentity(current?.category ?? current?.name, h.category, h.status)
    : "";
  const conflict = offered && verdict === "Possible identity conflict";
  function clear(text = "") {
    pending.current?.abort();
    pending.current = null;
    clearTimeout(expiry.current);
    setBusy(false);
    show(undefined);
    edit("");
    say(text);
  }
  async function swap() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    say("Loading replacement…");
    try {
      const image = await loadPhoto(next);
      if (controller.signal.aborted) return;
      const slots = [...photos.slots],
        images = [...photos.images];
      slots[id] = next;
      images[id] = image;
      replace({ ...photos, slots, images, revision: photos.revision + 1 });
    } catch {
      if (!controller.signal.aborted) clear("Photo unavailable.");
    }
  }
  async function identify() {
    if (
      pending.current ||
      !eligible(s, id, performance.now()) ||
      loaded !== url
    )
      return;
    clear("Preparing vision model…");
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    const timer = setTimeout(() => {
      if (!controller.signal.aborted) say("Analyzing selected object…");
    }, 500);
    const evidence = {
      source: "development-v1",
      fixture,
      view,
      crop: { x, y, size },
      marker: id,
      frame: s.frame,
      revision: photos.revision,
      observed_ms: Math.round(Date.now() - (performance.now() - s.time)),
      correlation: crypto.randomUUID().replaceAll("-", ""),
      model,
    };
    try {
      const answer = result.parse(
        await request(
          "/ai/vision/identify",
          "POST",
          evidence,
          controller.signal,
        ),
      );
      if (controller.signal.aborted) return;
      if (
        JSON.stringify(answer.evidence) !== JSON.stringify(evidence) ||
        !eligible(latest.current, id, performance.now()) ||
        latest.current.frame < s.frame
      )
        return clear("Observation changed. Select again.");
      show(answer);
      const suggestion = answer.hypothesis;
      if (suggestion && suggestion.status === "suggested" && size >= 50) {
        edit(suggestion.category);
        if (
          compareIdentity(
            current?.category ?? current?.name,
            suggestion.category,
            suggestion.status,
          ) === "Possible identity conflict"
        )
          hold();
        say("Suggestion ready · review before saving");
      } else {
        if (current) hold();
        say(
          "Unable to identify reliably. Check the photo or register manually.",
        );
      }
      deadline.current = performance.now() + 90000;
      expiry.current = window.setTimeout(
        () => clear("Suggestion expired. Compare again."),
        90000,
      );
    } catch (error) {
      if (!controller.signal.aborted)
        say(
          error instanceof RequestError && [429, 409].includes(error.status)
            ? "Waiting for available resources or a fresh observation. Try again shortly."
            : error instanceof RequestError &&
                error.code === "insufficient_memory"
              ? "Insufficient memory. Wait before trying again."
              : "Model unavailable or request denied. Manual registration is available.",
        );
    } finally {
      clearTimeout(timer);
      if (!controller.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  function save() {
    if (response && performance.now() >= deadline.current)
      return clear("Suggestion expired. Compare again.");
    if (!eligible(s, id, performance.now())) return clear("Stale observation.");
    const value = validName(name, names, id);
    if (!value) return say("Use a unique name of 1 to 64 characters.");
    const same = offered && value === h.category;
    commit({
      name: value,
      category: same ? h.category : undefined,
      source: same
        ? "Confirmed suggestion"
        : offered
          ? "Edited suggestion"
          : "User confirmed",
    });
    clear("Identity confirmed.");
  }
  return (
    <>
      <div className="photo-row">
        <img
          key={url}
          src={url}
          alt={"Selected development region for marker " + id}
          onLoad={() => load(url)}
          onError={() => {
            load("");
            clear("Preview unavailable.");
          }}
        />
        <div>
          <strong>
            Development photo {fixture + 1} · {size * 4} × {size * 4}
          </strong>
          <p>
            Original photo region, independent of scene effects and mirror. Only
            this preview goes to the local model. No camera input.
          </p>
          <label>
            Local vision model
            <select
              value={model}
              onChange={(e) => {
                clear();
                setModel(e.target.value);
              }}
            >
              <option value={four}>Qwen3-VL 4B</option>
              <option value={four.replace("4b", "2b")}>Qwen3-VL 2B</option>
            </select>
          </label>
        </div>
      </div>
      <details>
        <summary>Adjust region or test marker</summary>
        <label>
          Image treatment
          <select
            value={view}
            onChange={(e) => {
              clear();
              setView(e.target.value);
            }}
          >
            <option value="plain">Original</option>
            <option value="tag">Fixed test pattern</option>
            <option value="masked">Masked corner</option>
          </select>
        </label>
        {["Size", "Left", "Top"].map((label, i) => (
          <label key={label}>
            {label} · {[size, x, y][i]}%
            <input
              type="range"
              min={i ? 0 : 25}
              max={i ? 100 - size : 100}
              value={[size, x, y][i]}
              onChange={(e) => {
                clear();
                const n = +e.target.value;
                if (!i) {
                  left(0);
                  top(0);
                }
                [resize, left, top][i](n);
              }}
            />
          </label>
        ))}
      </details>
      {!ready && <p>Wait for a single stable marker with reliable evidence.</p>}
      <div className="rw-tools">
        <button
          className="rw-start"
          disabled={!ready || busy || loaded !== url}
          onClick={() => void identify()}
        >
          {current ? "Compare identity" : "Identify object"}
        </button>
        {busy && (
          <button onClick={() => clear("Cancelled.")}>Cancel analysis</button>
        )}
      </div>
      <p role="status">{message}</p>
      {h && response && (
        <div className={conflict ? "review" : "suggestion"}>
          <strong>
            {size < 50 ? "Limited crop · check manually" : verdict}
          </strong>
          <p>
            Local AI · {h.status} · <b>{h.category}</b> · {h.feature}
          </p>
          {conflict && (
            <p>
              Previously confirmed as {current?.name}. Disagreement alone cannot
              establish a transfer.
            </p>
          )}
          <small>
            {view} · {response.quality} · {response.warm ? "warm" : "cold"} ·{" "}
            {Math.round(response.elapsed_ms)} ms
          </small>
        </div>
      )}
      <label>
        {offered ? "Edit suggested name" : "Object name"}
        <input
          maxLength={64}
          value={name}
          onChange={(e) => edit(e.target.value)}
          disabled={busy}
          autoComplete="off"
        />
      </label>
      <div className="rw-tools">
        <button disabled={!ready || busy || !name.trim()} onClick={save}>
          {offered
            ? conflict
              ? "Confirm replacement"
              : name === h.category
                ? "Confirm suggestion"
                : "Save correction"
            : current
              ? "Rename object"
              : "Register manually"}
        </button>
        {current && (paused || h) && (
          <button
            disabled={!ready || busy}
            onClick={() => {
              if (eligible(s, id, performance.now())) {
                commit(current);
                clear("Existing identity kept.");
              }
            }}
          >
            Keep existing identity
          </button>
        )}
        {h && (
          <button onClick={() => clear("Suggestion rejected.")}>
            Reject suggestion
          </button>
        )}
        {current && (
          <button
            disabled={busy}
            onClick={() => {
              commit();
              clear("Registration removed.");
            }}
          >
            Remove registration
          </button>
        )}
      </div>
      {fixture === 0 && size === 100 && view === "plain" && (
        <details>
          <summary>Historical replay · Photo 1</summary>
          <p>
            Recorded 4B suggestion · Calculator · digital display showing number
            0 · 5,339 ms cold. Development run v2. This example cannot register
            an object.
          </p>
        </details>
      )}
      <details>
        <summary>Replace object on this marker</summary>
        <label>
          Replacement photo
          <select value={next} onChange={(e) => choose(+e.target.value)}>
            {Array.from({ length: 28 }, (_, i) => (
              <option key={i} value={i}>
                Photo {i + 1}
              </option>
            ))}
          </select>
        </label>
        <img width="100" src={photoUrl(next)} alt="Replacement preview" />
        <button disabled={busy || next === fixture} onClick={() => void swap()}>
          Replace object
        </button>
      </details>
    </>
  );
}
