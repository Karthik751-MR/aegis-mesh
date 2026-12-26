import {
  ArrowUp,
  ArrowDown,
  Check,
  Copy,
  Plus,
  Trash2,
  FileCheck2,
  TriangleAlert,
  RotateCcw,
} from "lucide-react";
import { useState } from "react";
import {
  describe,
  exchange,
  label,
  type Procedure,
  type Workflow,
  type RecordState,
} from "./domain";
import type { Lab } from "./useLab";

export function Steps({ s, lab }: { s: Procedure; lab: Lab }) {
  const initial = lab.report?.initial;
  function save(observed: string[], event: string, completed = s.completed) {
    lab.edit({ ...s, observed, completed }, event);
  }
  const available = s.expected.filter(
    (t) => !s.completed.includes(t.id) && !s.observed.includes(t.id),
  );
  return (
    <div className="process">
      <div className="bar">
        <h3>Required dependencies</h3>
        <button
          className="quiet"
          onClick={() =>
            save(
              s.expected.filter((t) => !t.optional).map((t) => t.id),
              "Reference restored",
              [],
            )
          }
        >
          <RotateCcw />
          Restore procedure
        </button>
      </div>
      <div className="chain">
        {s.expected.map((t) => (
          <span key={t.id}>
            {t.requires.length > 0 && "→ "}
            {label(t.id)}
            {t.optional && " (optional)"}
          </span>
        ))}
      </div>
      <h3>Observed sequence</h3>
      {s.completed.map((k) => (
        <div key={k} className="step good">
          <Check />
          {label(k)} · Completed
        </div>
      ))}
      {s.observed.map((k, i) => {
        const problems = initial?.differences.filter(
          (d) =>
            d.entity === k &&
            Number(d.id.split(":").at(-1)) === i + 1 + s.completed.length,
        );
        const name = label(k);
        return (
          <div
            key={k + i}
            className={"step " + (problems?.length ? "bad" : "")}
          >
            <strong>{i + 1}</strong>
            <div className="grow">
              <b>{name}</b>
              {problems?.map((d) => (
                <p key={d.id}>{describe(d)}</p>
              ))}
              {!problems?.length && initial?.correct.includes(k) && (
                <p>Prerequisites satisfied</p>
              )}
            </div>
            <div className="row">
              {i === 0 && (
                <button
                  aria-label={"Complete " + name}
                  title="Complete first step"
                  disabled={
                    !initial?.correct.includes(k) ||
                    s.observed.lastIndexOf(k) !== 0
                  }
                  onClick={() =>
                    save(s.observed.slice(1), "Completed " + name, [
                      ...s.completed,
                      k,
                    ])
                  }
                >
                  <Check />
                </button>
              )}
              {[-1, 1].map((offset) => (
                <button
                  key={offset}
                  aria-label={
                    (offset === -1 ? "Move up " : "Move down ") + name
                  }
                  disabled={!s.observed[i + offset]}
                  onClick={() =>
                    save(exchange(s.observed, i, i + offset), "Moved " + name)
                  }
                >
                  {offset === -1 ? <ArrowUp /> : <ArrowDown />}
                </button>
              ))}
              <button
                aria-label={"Duplicate " + name}
                disabled={s.observed.length + s.completed.length >= 32}
                onClick={() =>
                  save(
                    [...s.observed.slice(0, i), k, ...s.observed.slice(i)],
                    "Duplicated " + name,
                  )
                }
              >
                <Copy />
              </button>
              <button
                aria-label={"Remove " + name}
                onClick={() =>
                  save(
                    s.observed.filter((_, j) => j !== i),
                    "Removed " + name,
                  )
                }
              >
                <Trash2 />
              </button>
            </div>
          </div>
        );
      })}
      {available.length > 0 && (
        <div className="row add">
          {available.map((t) => (
            <button
              key={t.id}
              disabled={s.observed.length + s.completed.length >= 32}
              onClick={() =>
                save([...s.observed, t.id], "Added " + label(t.id))
              }
            >
              <Plus />
              {label(t.id)} · {t.optional ? "Optional" : "Missing"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Batch({ s, lab }: { s: Workflow; lab: Lab }) {
  const [filter, setFilter] = useState("All");
  const initial = lab.report?.initial;
  const pending = s.observed.filter((r) => r.status === "pending"),
    done = initial?.correct.length;
  const review = initial?.differences
    .filter((d) => d.clarification)
    .map((d) => d.entity);
  const [page, setPage] = useState(0);
  const visible = s.observed.filter(
    (r) =>
      filter === "All" ||
      r.status === filter ||
      (filter === "Review" && review?.includes(r.id)) ||
      (filter === "Verified" && initial?.correct.includes(r.id)),
  );
  const last = Math.max(0, Math.ceil(visible.length / 5) - 1),
    index = Math.min(last, page),
    start = 5 * index;
  function update(
    id: string,
    status: RecordState["status"],
    output: RecordState["output"],
    checkpoint: boolean,
    text: string,
  ) {
    lab.edit(
      {
        ...s,
        observed: s.observed.map((r) =>
          r.id === id ? { id, status, output, checkpoint } : r,
        ),
      },
      text + " · " + id,
    );
  }
  return (
    <div className="process">
      <div className="bar">
        <h3>Simulated document batch</h3>
        <span>{s.observed.length} operations</span>
      </div>
      <div className="stats">
        {[
          ["Verified", done],
          ["Pending", pending.length],
          ["Partial", s.observed.filter((r) => r.status === "partial").length],
          ["Failed", s.observed.filter((r) => r.status === "failed").length],
        ].map(([k, v]) => (
          <span key={k}>
            <b>{v ?? "–"}</b>
            {k}
          </span>
        ))}
      </div>
      <p>
        {done ?? "–"} verified {done === 1 ? "operation" : "operations"}{" "}
        preserved. Review flags ({review?.length ?? "–"}) can overlap these
        counts.
      </p>
      <div className="bar add">
        <button
          disabled={!pending.length}
          onClick={() =>
            update(
              pending[0].id,
              "partial",
              "unknown",
              false,
              "Interrupted processing",
            )
          }
        >
          <TriangleAlert />
          Interrupt next
        </button>
        <select
          aria-label="Filter operations"
          value={filter}
          onChange={(e) => {
            setPage(0);
            setFilter(e.target.value);
          }}
        >
          {["All", "Review", "Verified", "pending", "partial", "failed"].map(
            (t) => (
              <option key={t}>{t}</option>
            ),
          )}
        </select>
      </div>
      <div className="records">
        {!visible.length && <p>No matching operations.</p>}
        {visible.slice(start, start + 5).map((r) => {
          const verified = initial?.correct.includes(r.id);
          return (
            <div
              className={
                "step " +
                (verified ? "good" : review?.includes(r.id) ? "bad" : "")
              }
              key={r.id}
            >
              <FileCheck2 />
              <div className="grow">
                <b>
                  {label(r.id)} · {verified ? "verified" : r.status}
                </b>
                <p>
                  Output {r.output} ·{" "}
                  {r.checkpoint ? "checkpoint" : "no checkpoint"}
                </p>
              </div>
              <select
                aria-label={"Evidence for " + r.id}
                value=""
                onChange={(e) => {
                  switch (e.target.value) {
                    case "conflict":
                      update(
                        r.id,
                        "complete",
                        "conflict",
                        true,
                        "Conflicting evidence",
                      );
                      break;
                    case "absent":
                      update(
                        r.id,
                        "pending",
                        "absent",
                        false,
                        "Confirmed absent · ready to resume",
                      );
                      break;
                    case "match":
                      update(
                        r.id,
                        "complete",
                        "match",
                        false,
                        "Confirmed matching output",
                      );
                      break;
                    case "failed":
                      update(
                        r.id,
                        "failed",
                        "unknown",
                        false,
                        "Simulated failure",
                      );
                      break;
                    case "partial":
                      update(
                        r.id,
                        "partial",
                        "unknown",
                        false,
                        "Partial record",
                      );
                      break;
                  }
                }}
              >
                <option value="" disabled>
                  {review?.includes(r.id) ? "Reconcile…" : "Edit evidence…"}
                </option>
                <option value="conflict">Conflict</option>
                <option value="partial">Partial</option>
                <option value="failed">Failed</option>
                <option value="match">Confirm match</option>
                <option value="absent">Confirm absent</option>
              </select>
            </div>
          );
        })}
      </div>
      {last > 0 && (
        <div className="bar">
          <button disabled={!index} onClick={() => setPage(index - 1)}>
            Previous rows
          </button>
          <span>
            {start + 1}–{Math.min(start + 5, visible.length)} of{" "}
            {visible.length}
          </span>
          <button disabled={index === last} onClick={() => setPage(index + 1)}>
            Next rows
          </button>
        </div>
      )}
      <p className="hint">
        Edit simulated evidence to resolve uncertainty. Confirm a match to
        verify without repeating work.
      </p>
    </div>
  );
}
