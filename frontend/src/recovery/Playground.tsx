import { isFixture } from "../Runtime";
import { useState, useEffect, useRef } from "react";
import {
  Cpu,
  Blocks,
  ListChecks,
  Files,
  Presentation,
  Undo2,
  Redo2,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  Play,
  Pause,
  Square,
  Eye,
  StepForward,
  History,
  CheckCircle2,
  AlertCircle,
  Workflow,
  ChevronRight,
  Scale,
  ScanLine,
  X,
  LockKeyhole,
} from "lucide-react";
import { useRuntime, SwitchStatus } from "../Runtime";
import type { Profile } from "../account";
import { useLab, type Lab } from "./useLab";
import {
  actionName,
  describe,
  domains,
  examples,
  kinds,
  label,
  type Check,
} from "./domain";
import { Board, Strip } from "./Board";
import { Steps, Batch } from "./Processes";
import "./playground.css";

function Prediction({ check }: { check: Check }) {
  const s = check.predicted;
  return (
    <div className="prediction">
      {s.kind === "board" ? (
        <Strip slots={s.observed} />
      ) : s.kind === "procedure" ? (
        <p>{s.observed.map(label).join(" → ")}</p>
      ) : (
        <p>
          {check.remaining.correct.length} verified operations ·{" "}
          {check.changed.map(label).join(", ") || "No edits"}
        </p>
      )}
      <p>
        {check.remaining.differences.length} remaining ·{" "}
        {label(check.semantic).toLowerCase()}
      </p>
    </div>
  );
}
function Explanation({ check, lab }: { check: Check; lab: Lab }) {
  return (
    <>
      {check.actions.length ? (
        <ol>
          {check.actions.map((a, i) => (
            <li key={i}>
              {i + 1}. {actionName(a)}
              {check.applied === i && " · blocked"}
            </li>
          ))}
        </ol>
      ) : (
        <p>No action</p>
      )}
      <div
        className={
          "result " +
          (check.semantic === "VERIFIED" ||
          check.semantic === "NO_ACTION_REQUIRED"
            ? "good"
            : "bad")
        }
      >
        {label(check.status)}
      </div>
      <p>
        {check.actions.length > 0 &&
          check.semantic === "VERIFIED" &&
          "Predicted · "}
        {check.semantic === "VERIFIED" ||
        check.semantic === "NO_ACTION_REQUIRED"
          ? check.predicted.kind === "board"
            ? "All components match the target arrangement."
            : check.predicted.kind === "procedure"
              ? "The schedule satisfies the prerequisites."
              : "All simulated outputs have matching checkpoints."
          : check.semantic === "GOAL_NOT_REACHED"
            ? "Rejected · " +
              check.remaining.differences.length +
              " discrepancies would remain."
            : check.explanation}
      </p>
      {check.lower_cost_known && (
        <p>A verified alternative has a lower calculated cost.</p>
      )}
      <details>
        <summary>Verification details</summary>
        <dl>
          {[
            ["Actions", check.actions.length],
            ["Simulated", check.applied + " of " + check.actions.length],
            [
              "Cost",
              check.cost ? check.cost.total_units / 60000 : "Unavailable",
            ],
            ["Correct work disturbed", check.disturbed.join(", ") || "None"],
            ["Permission", check.governance.decision],
            [
              "Action count",
              check.lower_cost_known
                ? "Lower cost available"
                : lab.report?.search === "OPTIMAL_ACTION_COUNT" &&
                    check.actions.length ===
                      lab.report.deterministic?.actions.length &&
                    check.remaining.differences.length === 0 &&
                    check.applied === check.actions.length
                  ? "Minimum"
                  : "Unproven",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p>{check.explanation}</p>
        <p>Semantic result · {label(check.semantic)}</p>
        {lab.state.kind === "board" && (
          <>
            <h4>Original state</h4>
            <Strip slots={lab.state.observed} />
          </>
        )}
        <h4>Predicted outcome</h4>
        <Prediction check={check} />
      </details>
      {check.remaining.differences.slice(0, 3).map((d) => (
        <p key={d.id}>{describe(d)}</p>
      ))}
    </>
  );
}

function Comparison({ lab, user }: { lab: Lab; user: Profile }) {
  const allowed = user.permissions.includes("ai.generate");
  return user.permissions.includes("ai.view") && lab.state.kind === "board" ? (
    <RuntimeComparison lab={lab} user={user} allowed={allowed} />
  ) : (
    <Plans lab={lab} allowed={allowed} />
  );
}
function RuntimeComparison({
  lab,
  user,
  allowed,
}: {
  lab: Lab;
  user: Profile;
  allowed: boolean;
}) {
  const runtime = useRuntime(user);
  return <Plans lab={lab} allowed={allowed} runtime={runtime} />;
}
function Plans({
  lab,
  allowed,
  runtime,
}: {
  lab: Lab;
  allowed: boolean;
  runtime?: ReturnType<typeof useRuntime>;
}) {
  const models = runtime?.isSuccess ? runtime.data.models : [];
  const waiting = models.some((m) => m.loaded && m.name !== lab.model);

  const { report, state, ai, busy, playing } = lab;
  const [expanded, expand] = useState(true);
  const replay =
    lab.scenario === examples[8] &&
    state.kind === "board" &&
    state.observed.map((p) => p?.id).join("") === "ABC" &&
    state.observed.map((p) => p?.orientation).join("") === "010" &&
    state.expected.map((p) => p?.id).join("") === "ABC" &&
    state.expected.every((p) => p?.orientation === 0) &&
    !state.locked.length;
  return (
    <section className="surface compare">
      <div className="bar pad">
        <h2>
          <button
            className="quiet"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            <Scale />
            Plan comparison{" "}
            <ChevronRight className={expanded ? "rotate-90" : ""} />
          </button>
        </h2>
        {state.kind === "board" && (
          <div className="row">
            {replay && (
              <button
                onClick={() => {
                  expand(true);
                  void lab.analyze(true);
                }}
                disabled={!!busy || playing || !report}
              >
                Replay Experiment G
              </button>
            )}
            <select
              aria-label="Local model"
              value={lab.model}
              disabled={playing}
              onChange={(e) => lab.changeModel(e.target.value)}
            >
              <option>qwen2.5:7b</option>
              <option>qwen2.5:0.5b</option>
            </select>
            {busy === "AI" ? (
              <button onClick={lab.cancelAI}>
                <X />
                Cancel analysis
              </button>
            ) : (
              <button
                className="accent"
                disabled={
                  waiting ||
                  !allowed ||
                  !report ||
                  !!busy ||
                  playing ||
                  !lab.canAI
                }
                onClick={() => {
                  expand(true);
                  void lab.analyze();
                }}
              >
                <Cpu />
                Ask local AI
              </button>
            )}
          </div>
        )}
      </div>
      <div className="columns" hidden={!expanded}>
        {state.kind === "board" && (
          <div>
            <h3>Original AI proposal</h3>
            {runtime && (!ai || lab.aiError || waiting) && (
              <>
                <button
                  className="quiet"
                  disabled={runtime.isFetching}
                  onClick={() => void runtime.refetch()}
                >
                  <RefreshCw />
                  Refresh runtime
                </button>
                {runtime.isSuccess ? (
                  <>
                    <SwitchStatus
                      requested={lab.model}
                      models={models}
                      busy={busy === "AI" && !replay}
                    />
                    {isFixture(runtime.data.version) && (
                      <small>Synthetic runtime fixture</small>
                    )}
                  </>
                ) : (
                  <p>
                    {runtime.isPending
                      ? "Checking runtime…"
                      : "Runtime status unavailable."}
                  </p>
                )}
              </>
            )}
            {busy === "AI" && <p role="status">Analyzing locally…</p>}
            {lab.aiError && <p className="bad">{lab.aiError}</p>}
            {!ai && !busy && !waiting && (
              <p>
                {!allowed
                  ? "Generation permission required."
                  : !lab.canAI
                    ? "Use a fully observed board without vacancies or explicit edges for live inference."
                    : "Request a proposal to see how it compares with Core’s verified plan."}
              </p>
            )}
            {ai && (
              <>
                <p>
                  {ai.label}
                  {ai.ms !== undefined &&
                    " · " +
                      Math.round(ai.ms) +
                      " ms · " +
                      (ai.reason ?? "unknown stop")}
                </p>
                <details>
                  <summary>Original response · {ai.structure}</summary>
                  <p>Structure · {ai.structure}</p>
                  <code>{ai.raw}</code>
                </details>
                {ai.report?.original ? (
                  <>
                    <Explanation check={ai.report.original} lab={lab} />
                    <button
                      onClick={() => lab.previewAI()}
                      disabled={
                        !!busy ||
                        playing ||
                        ai.report.original.governance.decision !== "ALLOW"
                      }
                    >
                      <Eye />
                      Preview AI outcome
                    </button>
                  </>
                ) : ai.structure !== "valid" ? (
                  <p className="bad">
                    {ai.structure === "incomplete"
                      ? "Generation did not stop normally."
                      : "The response failed the action schema."}{" "}
                    No actions accepted.
                  </p>
                ) : (
                  <p>
                    {busy
                      ? "Verification pending"
                      : "Verification unavailable. No AI actions accepted."}
                  </p>
                )}
              </>
            )}
          </div>
        )}
        <div>
          <h3>Deterministic plan</h3>
          {report?.deterministic ? (
            <Explanation check={report.deterministic} lab={lab} />
          ) : (
            <p>{report ? label(report.search) : "Awaiting analysis"}</p>
          )}
        </div>
        <div>
          <h3>Selected recommendation</h3>
          {report && (
            <p
              className={
                report.source === "abstain" ? "source abstain" : "source"
              }
            >
              {report.source === "verified_proposal"
                ? "Verified AI proposal"
                : report.source === "deterministic"
                  ? "Deterministic recovery"
                  : "Abstain"}
            </p>
          )}
          {lab.selected ? (
            <>
              <p className="recommended">
                {lab.selected.actions.length
                  ? actionName(lab.selected.actions[0])
                  : "No action required"}
              </p>
              <p>
                {lab.selected.actions.length > 0 && "Predicted · "}
                {lab.selected.actions.length > 1
                  ? lab.selected.actions.length + " steps · "
                  : ""}
                {state.kind === "board"
                  ? "All components restored"
                  : state.kind === "procedure"
                    ? "Prerequisites satisfied"
                    : "Matching checkpoints"}{" "}
                in simulation.
              </p>
              <details>
                <summary>Inspect selected plan</summary>
                <Explanation check={lab.selected} lab={lab} />
              </details>
            </>
          ) : (
            <p>No permitted plan selected.</p>
          )}
        </div>
      </div>
    </section>
  );
}

function Guidance({ lab }: { lab: Lab }) {
  const { report, state, busy, playing, selected, notice } = lab;
  const diff = report?.initial.differences,
    actions = report?.recommendation,
    complete = diff?.length === 0;
  const blocked = !actions?.length || !!busy || playing;
  const denied = selected?.governance ?? report?.deterministic?.governance;
  const total =
    state.kind === "procedure"
      ? state.expected.filter(
          (t) =>
            !t.optional ||
            state.observed.includes(t.id) ||
            state.completed.includes(t.id),
        ).length
      : state.expected.filter(Boolean).length;
  const list = diff?.filter((d) => d.kind !== "pending");
  return (
    <section className="surface guide">
      <div className="bar">
        <h2>
          <Workflow />
          Recovery guide
        </h2>
        <button
          className="quiet"
          title="Recalculate"
          aria-label="Recalculate"
          onClick={lab.recalc}
        >
          <RefreshCw />
        </button>
      </div>
      <div aria-live="polite">
        {lab.failure ? (
          <p className="bad">{lab.failure}</p>
        ) : !report ? (
          <p>
            {notice.startsWith("Previous plan") && "Previous plan outdated · "}
            Checking the latest state…
          </p>
        ) : (
          <>
            <div
              className={
                "outcome " + (complete ? "good" : actions ? "" : "warn")
              }
            >
              {complete ? (
                <CheckCircle2 />
              ) : actions ? (
                <ShieldCheck />
              ) : (
                <AlertCircle />
              )}
              <strong>
                {complete
                  ? "Target verified"
                  : actions
                    ? actions.length +
                      " " +
                      (report.search === "OPTIMAL_ACTION_COUNT"
                        ? "minimum "
                        : "") +
                      "action" +
                      (actions.length === 1 ? "" : "s")
                    : "Review required"}
              </strong>
            </div>
            <div className="gauge">
              <span
                style={{
                  width: (100 * report.initial.correct.length) / total + "%",
                }}
              />
            </div>
            <div className="bar counts">
              <span>
                {report.initial.correct.length} of {total} correct
              </span>
              <span>
                {diff?.length}{" "}
                {diff?.length === 1 ? "discrepancy" : "discrepancies"}
              </span>
            </div>
            {notice && <p className="notice">{notice}</p>}
            {!actions && !complete && !denied && (
              <p>
                {report.search === "SEARCH_LIMIT_REACHED"
                  ? "Search budget reached. No optimality proof."
                  : report.search === "UNREACHABLE"
                    ? "Check missing pieces and locked slots."
                    : report.search === "INSUFFICIENT_INFORMATION"
                      ? "Resolve unknown or conflicting evidence before recovery."
                      : label(report.search).toLowerCase()}
              </p>
            )}
          </>
        )}
      </div>
      {list && list.length > 0 && (
        <div
          className="issues"
          role="region"
          tabIndex={0}
          aria-label="Observed differences"
        >
          {list.map((d) => (
            <p key={d.id} className={d.clarification ? "" : "issue"}>
              {describe(d)}
            </p>
          ))}
        </div>
      )}
      {selected && actions && actions.length > 0 && (
        <ol
          className="plan-list"
          tabIndex={0}
          aria-label="Verified action sequence"
        >
          {actions.map((a, i) => {
            const effect = selected.effects[i];
            return (
              <li key={i}>
                <span>{i + 1}</span>
                <div>
                  <b>{actionName(a)}</b>
                  <p>
                    {a.type === "SWAP"
                      ? "Exchange " +
                        effect.affected.join(" and ") +
                        " to restore placement."
                      : a.type === "ROTATE"
                        ? "Correct the orientation of " +
                          effect.affected.join(", ") +
                          "."
                        : a.type === "VERIFY_OUTPUT"
                          ? "Matching output needs a checkpoint."
                          : a.type === "RESUME_OPERATION"
                            ? "Pending with no output."
                            : "Restore prerequisite order."}
                  </p>
                  <small>
                    {effect.remaining_errors === 0
                      ? "Would restore target"
                      : effect.remaining_errors + " predicted remaining"}{" "}
                    · Cost {effect.unit_cost}
                  </small>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {denied && (
        <div
          className={
            "policy " + (denied.decision === "ALLOW" ? "good" : "warn")
          }
        >
          <ShieldCheck />
          {denied.decision === "ALLOW"
            ? "Simulation permitted"
            : denied.explanation}
        </div>
      )}
      <div className="controls">
        <button disabled={blocked} onClick={() => lab.advance(false)}>
          <Eye />
          Preview next
        </button>
        <button
          className="solid"
          disabled={blocked}
          onClick={() => lab.advance(true)}
        >
          <StepForward />
          Apply next
        </button>
        {playing ? (
          <button onClick={() => lab.pause()}>
            <Pause />
            Pause
          </button>
        ) : (
          <button disabled={blocked} onClick={lab.play}>
            <Play />
            {state.kind === "workflow" ? "Start processing" : "Play recovery"}
          </button>
        )}
        <button
          disabled={!playing && !lab.preview && !busy}
          onClick={() => lab.pause(true)}
        >
          <Square />
          Stop
        </button>
      </div>
    </section>
  );
}
export function Playground({ user }: { user: Profile }) {
  if (
    !user.roles.some(
      (role) => role === "operator" || role === "administrator",
    ) ||
    !user.permissions.includes("governance.own")
  )
    return (
      <section className="preview">
        <h1>Recovery Playground</h1>
        <p>
          Access requires an operator or administrator with recovery permission.
        </p>
      </section>
    );
  return <Workspace user={user} />;
}
function Workspace({ user }: { user: Profile }) {
  const [full, setFull] = useState(false),
    [fullError, setFullError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  const lab = useLab(),
    { state: s, report, scenario } = lab;
  const [overlay, setOverlay] = useState(true);
  const [present, setPresent] = useState(false),
    [technical, setTechnical] = useState(false);
  const title =
    s.kind === "board"
      ? "Match each component to its target slot and orientation."
      : s.kind === "workflow"
        ? "Finish the batch without repeating verified operations."
        : "Restore missing prerequisites while preserving valid work.";
  const count = s.expected.length;
  const cases = kinds[s.kind];
  const preview = lab.preview;
  useEffect(() => {
    const element = dialog.current;
    if (!preview || !element) return;
    element.showModal();
    return () => element.close();
  }, [preview]);

  return (
    <div className={"lab " + (present ? "present" : "")}>
      <div className="bar lab-title">
        <div>
          <h1>Recovery Playground</h1>
          <p>{title}</p>
        </div>
        <div className="row">
          <span className="sim">
            <ScanLine />
            Simulation only
          </span>
          {present && document.fullscreenEnabled && (
            <button
              onClick={async () => {
                try {
                  setFullError(false);
                  if (full) await document.exitFullscreen();
                  else await document.documentElement.requestFullscreen();
                } catch {
                  setFullError(true);
                }
              }}
            >
              {full ? "Exit fullscreen" : "Fullscreen"}
            </button>
          )}
          {present && fullError && (
            <span role="status">Fullscreen unavailable</span>
          )}
          <button
            aria-pressed={present}
            onClick={() => {
              if (full) void document.exitFullscreen();
              setPresent(!present);
              window.scrollTo(0, 0);
            }}
          >
            <Presentation />
            {present ? "Exit presentation" : "Present"}
          </button>
        </div>
      </div>
      <div className="modes">
        {[Blocks, ListChecks, Files].map((Icon, i) => {
          const kind = (["board", "procedure", "workflow"] as const)[i];
          return (
            <button
              key={kind}
              aria-pressed={s.kind === kind}
              onClick={() => {
                if (s.kind !== kind) lab.load(kind);
              }}
            >
              <Icon />
              {domains[kind]}
            </button>
          );
        })}
      </div>
      <div className="bar toolbar">
        <div className="row">
          <select
            aria-label="Scenario"
            value={scenario}
            onChange={(e) => lab.load(s.kind, e.target.value, count)}
          >
            {cases.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          {s.kind !== "procedure" && (
            <select
              aria-label="Environment size"
              value={count}
              onChange={(e) =>
                lab.load(
                  s.kind,
                  [examples[8], examples[10]].includes(scenario)
                    ? examples[0]
                    : scenario,
                  Number(e.target.value),
                )
              }
            >
              {(s.kind === "board" ? [3, 6, 8, 12, 16] : [10, 20, 32]).map(
                (v) => (
                  <option key={v} value={v}>
                    {v} {s.kind === "board" ? "slots" : "operations"}
                  </option>
                ),
              )}
            </select>
          )}
        </div>
        <div className="row">
          <button
            disabled={!lab.canUndo}
            onClick={lab.undo}
            aria-label="Undo"
            title="Previous state"
          >
            <Undo2 />
          </button>
          <button
            disabled={!lab.canRedo}
            onClick={lab.redo}
            aria-label="Redo"
            title="Redo"
          >
            <Redo2 />
          </button>
          <button onClick={() => lab.load(s.kind, scenario, count)}>
            <RotateCcw />
            {present ? "Reset demonstration" : "Reset"}
          </button>
          <button
            aria-pressed={technical}
            onClick={() => setTechnical(!technical)}
          >
            Technical
          </button>
        </div>
      </div>
      {scenario === examples[10] && (
        <p className="notice">
          Explicit exchange graph · Core stops at its search budget. Try a
          simpler arrangement or reset to Simple exchange.
        </p>
      )}
      {scenario === examples[7] && (
        <p className="notice">
          Apply the first step, then choose Add swap to trigger replanning.
        </p>
      )}
      {scenario === examples[8] && (
        <p className="notice">
          Historical Experiment G example · Choose Replay Experiment G in Plan
          comparison to verify the recorded response.
        </p>
      )}
      <div className="bench">
        <section className="surface visual">
          <div className="bar pad">
            <h2>
              {s.kind === "board" ? (
                <>
                  <Blocks />
                  Component board
                </>
              ) : s.kind === "procedure" ? (
                <>
                  <ListChecks />
                  Procedure editor
                </>
              ) : (
                <>
                  <Files />
                  Processing queue
                </>
              )}
            </h2>
            <span className="version">State v{s.version}</span>
          </div>
          {s.kind === "board" ? (
            <Board overlay={overlay} setOverlay={setOverlay} lab={lab} s={s} />
          ) : s.kind === "procedure" ? (
            <Steps lab={lab} s={s} />
          ) : (
            <Batch lab={lab} s={s} />
          )}
        </section>
        <Guidance lab={lab} />
      </div>
      {preview && (
        <dialog
          ref={dialog}
          className="surface popup"
          aria-label="Isolated simulation"
          onCancel={() => lab.setPreview(undefined)}
        >
          <div className="bar">
            <h2>Isolated simulation</h2>
            <button autoFocus onClick={() => lab.setPreview(undefined)}>
              <X />
              Close preview
            </button>
          </div>
          <h3>Current · Discrepancies {report?.initial.differences.length}</h3>
          {s.kind === "board" ? (
            <Strip slots={s.observed} />
          ) : (
            <p>
              {s.kind === "procedure"
                ? s.observed.map(label).join(" → ")
                : report?.initial.correct.length + " verified"}
            </p>
          )}
          <h3>
            Predicted ·{" "}
            {preview.actions.map(actionName).join(", ") || "No action"}
          </h3>
          <Prediction check={preview} />
          {report?.deterministic && (
            <>
              <h3>Full deterministic outcome</h3>
              <Prediction check={report.deterministic} />
            </>
          )}
          <p>Preview only. The observed state has not changed.</p>
        </dialog>
      )}
      <Comparison lab={lab} user={user} />
      {technical && (
        <section className="surface pad">
          <h2>
            <LockKeyhole />
            Technical verification
          </h2>
          <p>
            {s.kind === "board"
              ? s.edges
                ? "Bounded breadth-first search · Only listed unlocked edges"
                : "Permutation cycles and shortest turns · Distinct unlocked slots required"
              : s.kind === "procedure"
                ? "Dependency graph · Prerequisites must precede each scheduled step"
                : "Evidence classification · Resume only pending reversible work without output"}
          </p>
          <p>
            Search {report?.search} · {report?.searched_states} visited · Graph
            ceilings 4,096 states, 28 edges deep, 200 ms by default. Plan round
            trip {report ? lab.latency.toFixed(1) + " ms" : "pending"}.
          </p>
          <button aria-pressed={lab.adapter} onClick={lab.toggleAdapter}>
            Adapter policy preview {lab.adapter ? "on" : "off"}
          </button>
          <pre tabIndex={0}>
            {JSON.stringify({ state: s, report }, null, 2)}
          </pre>
        </section>
      )}
      <details className="surface timeline">
        <summary>
          <History />
          Session timeline <span>{lab.events.length} events</span>
          <ChevronRight />
        </summary>
        <div>
          {lab.events.map((entry, i) => (
            <button key={i} onClick={() => lab.restore(entry)}>
              <span>v{entry.version}</span>
              {entry.text}
              <Undo2 />
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
