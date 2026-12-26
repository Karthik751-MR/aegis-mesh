import { isFixture } from "./Runtime";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartColumn } from "lucide-react";
import { z } from "zod";
import { request, RequestError } from "./account";

const base = "/ai/runs";
const summary = z.object({
  id: z.uuid(),
  created: z.string(),
  failure: z.string().nullish(),
  attempted: z.number(),
  total: z.number(),
  options: z.object({
    model: z.string(),
    profile: z.string().nullish(),
    limit: z.number().optional(),
    seed: z.number().optional(),
    difficulty: z.string().nullish(),
    trials: z.number().optional(),
    category: z.string().nullable(),
  }),
});
const rate = z.number().nullable();
const groups = z.record(
  z.string(),
  z.object({ correct: z.number(), total: z.number(), accuracy: rate }),
);
const stats = z.record(z.string(), z.number());
const detail = z.object({
  analysis: z
    .object({
      semantic: z.object({ n: z.number(), d: z.number() }),
      abstention: z.object({ n: z.number(), d: z.number(), rate }).optional(),
      diagnoses: z.array(z.array(z.string())),
      tokens: rate,
      timing: z.record(z.string(), stats),
    })
    .optional(),
  run: z.object({
    evaluator_version: z.string().optional(),
    prompt_version: z.string().optional(),
    id: z.uuid(),
    created: z.string(),
    digest: z.string(),
    runtime: z.string().nullable(),
    options: summary.shape.options,
    hardware: z.object({ used_mib: rate, gpu_percent: rate }).nullable(),
    peak_ram_mib: rate,
    rows: z.array(
      z.object({
        case_id: z.string(),
        difficulty: z.string().optional(),
        scenario: z.string(),
        category: z.string(),
        expected: z.string(),
        explanation: z.string(),
        execution: z.string(),
        answer: z
          .object({
            output: z.string(),
            reason: z.string().nullish(),
            output_tokens: rate.optional(),
          })
          .nullable(),
        score: z
          .object({
            outcome: z.string(),
            semantic: z.boolean().nullable(),
            structural: z.boolean(),
            extra_actions: rate,
          })
          .nullable(),
      }),
    ),
  }),
  metrics: z.object({
    correct: z.number(),
    attempted: z.number(),
    accuracy: rate,
    structural: rate,
    semantic: rate,
    category: groups,
    difficulty: groups,
    failures: stats,
    timing: z.record(z.string(), z.record(z.string(), stats)),
  }),
});
type Run = z.infer<typeof summary>;
type Detail = z.infer<typeof detail>;
const percent = (n: number | null) =>
  n === null ? "—" : (n * 100).toFixed(1) + "%";
const format = (v?: number | null) => (v == null ? "—" : v.toFixed(2));
function Breakdown({
  title,
  values,
}: {
  title: string;
  values: z.infer<typeof groups>;
}) {
  return (
    <section>
      <h3>{title}</h3>
      {Object.entries(values).map(([k, v]) => (
        <div className="bench-bar" key={k}>
          <span>{k}</span>
          <meter aria-label={k} value={v.accuracy ?? 0} max={1} />
          <span>
            {v.correct}/{v.total} · {percent(v.accuracy)}
          </span>
        </div>
      ))}
    </section>
  );
}
function Scores({ data }: { data: Detail }) {
  const { run, metrics: m } = data;
  const fixture = isFixture(run.digest) || isFixture(run.runtime ?? "");
  return (
    <article className="account-panel bench-card">
      <small>
        {configuration(run.options)} · {run.options.model} ·{" "}
        {new Date(run.created).toLocaleString()} ·{" "}
        {fixture
          ? "Synthetic benchmark fixture"
          : "Ollama " + (run.runtime ?? "unknown")}
      </small>
      <h2>{percent(m.accuracy)} task accuracy</h2>
      <progress
        aria-label="Task accuracy"
        value={m.correct}
        max={m.attempted || 1}
      />
      <p>
        {m.correct} correct / {m.attempted} attempted · Structure{" "}
        {percent(m.structural)} · Semantics on gradable answers{" "}
        {percent(m.semantic)}{" "}
        {data.analysis &&
          "(" + data.analysis.semantic.n + "/" + data.analysis.semantic.d + ")"}
      </p>
      <p>
        Incomplete {m.failures.incomplete ?? 0}/{m.attempted} (
        {percent(
          m.attempted ? (m.failures.incomplete ?? 0) / m.attempted : null,
        )}
        ) · Generated {data.analysis?.tokens ?? "—"} tokens
      </p>
      {data.analysis?.abstention && (
        <p>
          Correct abstentions {data.analysis.abstention.n}/
          {data.analysis.abstention.d} ·{" "}
          {percent(data.analysis.abstention.rate)}
        </p>
      )}
      {data.analysis && (
        <p>
          All starts · Median {format(data.analysis.timing.latency_ms?.median)}{" "}
          ms · p95 {format(data.analysis.timing.latency_ms?.p95)} ms ·{" "}
          {format(data.analysis.timing.tokens_per_second?.median)} tokens/s
        </p>
      )}
      <small>
        Prompt {run.prompt_version ?? "—"} · Evaluator{" "}
        {run.evaluator_version ?? "—"}
      </small>
      <Breakdown title="Category" values={m.category} />
      <Breakdown title="Difficulty" values={m.difficulty} />
      <h3>Failures and review</h3>
      {Object.entries(m.failures).map(([name, count]) => (
        <div className="gov-line" key={name}>
          {name.replaceAll("_", " ")} <strong>{count}</strong>
        </div>
      ))}
      {!Object.keys(m.failures).length && <small>No failures recorded</small>}
      {Object.entries(m.timing).map(([k, t]) => (
        <section key={k}>
          <h3>{k} start</h3>
          <p>
            Latency · {format(t.latency_ms?.median)} ms median ·{" "}
            {format(t.latency_ms?.p95)} ms p95
          </p>
          <small>
            Median first text {format(t.first_token_ms?.median)} ms · Load{" "}
            {format(t.load_ms?.median)} ms ·{" "}
            {format(t.tokens_per_second?.median)} tokens per second
          </small>
        </section>
      ))}
      {run.hardware && (
        <p>
          Peak VRAM {run.hardware.used_mib ?? "—"} MiB · RAM{" "}
          {run.peak_ram_mib ?? "—"} MiB · GPU {run.hardware.gpu_percent ?? "—"}%
        </p>
      )}
      {!fixture && <small>Model digest · {run.digest}</small>}
    </article>
  );
}
function configuration(options: Run["options"]) {
  return (
    (options.profile ??
      (options.limit === 96 &&
      options.seed === 42 &&
      options.trials === 1 &&
      !options.category &&
      !options.difficulty
        ? "A · Plain"
        : "Custom")) +
    " · " +
    (options.limit ?? "—") +
    " tokens"
  );
}
type Row = Detail["run"]["rows"][number];
function outcome(r: Row) {
  return r.execution === "completed"
    ? r.score?.outcome
    : r.execution === "incomplete"
      ? "incomplete"
      : "runtime_error";
}
function change(current: Row, prior: Row) {
  const hit = outcome(current) === "correct",
    was = outcome(prior) === "correct";
  return hit
    ? was
      ? "Retained"
      : "Improved"
    : was
      ? "Regressed"
      : "Still uncredited";
}
function PairSummary({ data, previous }: { data: Detail; previous: Detail }) {
  if (
    data.run.rows.length !== previous.run.rows.length ||
    data.run.rows.some((r, i) => r.case_id !== previous.run.rows[i].case_id)
  )
    return <p role="alert">Case order differs.</p>;
  const peak = data.run.hardware?.used_mib,
    basePeak = previous.run.hardware?.used_mib;
  const latency = data.analysis?.timing.latency_ms?.median,
    baseLatency = previous.analysis?.timing.latency_ms?.median;
  const changes = data.run.rows.map((r, i) => change(r, previous.run.rows[i]));
  return (
    <article className="account-panel bench-card">
      <h2>
        {data.run.digest === previous.run.digest
          ? "Same model · configuration comparison"
          : "Model comparison"}
      </h2>
      <p>
        {data.run.options.model} · {configuration(data.run.options)} compared
        with {previous.run.options.model} ·{" "}
        {configuration(previous.run.options)}
      </p>
      <p>
        Selected minus comparison · Median latency{" "}
        {latency != null && baseLatency != null
          ? format(latency - baseLatency) + " ms"
          : "—"}{" "}
        · Peak host VRAM{" "}
        {peak != null && basePeak != null ? peak - basePeak + " MiB" : "—"}
      </p>
      <div className="gov-actions">
        {["Improved", "Regressed", "Retained", "Still uncredited"].map((k) => (
          <strong key={k}>
            {k} {changes.filter((x) => x === k).length}
          </strong>
        ))}
      </div>
    </article>
  );
}
function Cases({ data, previous }: { data: Detail; previous?: Detail }) {
  const [status, setStatus] = useState("");
  const [category, filter] = useState("");
  const [transition, setTransition] = useState("");
  const [index, pick] = useState(0);
  const rows = data.run.rows.filter(
    (r, i) =>
      (!transition ||
        !previous ||
        (previous.run.rows[i]?.case_id === r.case_id &&
          change(r, previous.run.rows[i]) === transition)) &&
      (!category || r.category === category) &&
      (!status || status === outcome(r)),
  );
  const row = rows[index];
  const slot = data.run.rows.indexOf(row);
  const prior = previous?.run.rows[slot];
  return (
    <article className="account-panel bench-card">
      <h2>Failure analysis</h2>
      {previous && (
        <label>
          Filter change
          <select
            value={transition}
            onChange={(e) => {
              setTransition(e.target.value);
              pick(0);
            }}
          >
            <option value="">All changes</option>
            {["Improved", "Regressed", "Retained", "Still uncredited"].map(
              (k) => (
                <option key={k}>{k}</option>
              ),
            )}
          </select>
        </label>
      )}
      <label>
        Filter outcome
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            pick(0);
          }}
        >
          <option value="">All outcomes</option>
          <option value="correct">Correct</option>
          <option value="invalid_structure">Invalid structure</option>
          <option value="semantic_mismatch">Semantic mismatch</option>
          <option value="incomplete">Incomplete generation</option>
          <option value="human_review">Human review required</option>
          <option value="runtime_error">Runtime errors</option>
        </select>
      </label>
      <div className="account-grid">
        <label>
          Filter category
          <select
            value={category}
            onChange={(e) => {
              filter(e.target.value);
              pick(0);
            }}
          >
            <option value="">All categories</option>
            {Object.keys(data.metrics.category).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Case
          <select value={index} onChange={(e) => pick(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={i} value={i}>
                {r.case_id} ·{" "}
                {r.execution === "completed" ? r.score?.outcome : r.execution}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!row ? (
        <p role="status">No matching cases.</p>
      ) : (
        <>
          <h3>
            {row.case_id} · {row.category} · {row.difficulty}
          </h3>
          <p>{row.scenario}</p>
          <p>
            Termination {row.answer?.reason ?? "—"} ·{" "}
            {row.answer?.output_tokens ?? "—"} tokens ·{" "}
            {data.analysis?.diagnoses[slot]?.join(" · ").replaceAll("_", " ")}
          </p>
          <section>
            <h3>Expected answer</h3>
            <pre>{row.expected}</pre>
          </section>
          {prior && prior.case_id === row.case_id && (
            <strong>{change(row, prior)}</strong>
          )}
          <div className="account-grid">
            <section>
              <h3>{data.run.options.model} · Actual answer · untrusted</h3>
              <pre>{row.answer?.output ?? "No response"}</pre>
            </section>
            {prior && prior.case_id === row.case_id && (
              <section>
                <h3>
                  {previous?.run.options.model} ·{" "}
                  {outcome(prior)?.replaceAll("_", " ")}
                </h3>
                <pre>{prior.answer?.output ?? "No response"}</pre>
              </section>
            )}
          </div>
          <strong>
            {row.execution} ·{" "}
            {row.score?.outcome.replaceAll("_", " ") ?? "unscored"}
          </strong>
          <p>{row.explanation}</p>
          {row.score && (
            <small>
              Structure {row.score.structural ? "valid" : "invalid"} · Semantic
              result{" "}
              {row.score.semantic === null
                ? "unverified"
                : row.score.semantic
                  ? "valid"
                  : "incorrect"}
              {row.score.extra_actions !== null &&
                " · Extra moves " + row.score.extra_actions}
            </small>
          )}
        </>
      )}{" "}
    </article>
  );
}
function useRun(user: string, id: string) {
  return useQuery({
    queryKey: ["private", user, "evaluation", id],
    enabled: !!id,
    retry: false,
    queryFn: async ({ signal }) =>
      detail.parse(await request(base + "/" + id, "GET", undefined, signal)),
  });
}
function label(r: Run) {
  return (
    r.options.model +
    " · " +
    configuration(r.options) +
    " · " +
    new Date(r.created).toLocaleString() +
    " · " +
    (r.options.category ?? "All") +
    " · " +
    r.attempted +
    "/" +
    r.total
  );
}
export function Benchmark({
  user,
  loaded = [],
  model: defaultModel,
  models,
}: {
  user: string;
  model?: string;
  loaded?: string[];
  models?: string[];
}) {
  const installed = models ?? (defaultModel ? [defaultModel] : []);
  const [choice, choose] = useState("qwen2.5:0.5b");
  const model = installed.includes(choice) ? choice : undefined;
  const blocked = !!model && loaded.some((name) => name !== model);
  const history = useQuery({
    queryKey: ["private", user, "runs"],
    retry: false,
    queryFn: async ({ signal }) =>
      z.array(summary).parse(await request(base, "GET", undefined, signal)),
  });
  const [selected, select] = useState("");
  const [second, compare] = useState("");
  const [category, filter] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, update] = useState<Run>();
  const [error, notify] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const runs = history.data ?? [];
  const current = runs.find((r) => r.id === selected) ?? runs[0];
  const completed = runs.filter(
    (r) =>
      r.attempted === r.total &&
      r.id !== current?.id &&
      r.options.category === current?.options.category &&
      r.options.difficulty === current?.options.difficulty &&
      r.options.trials === current?.options.trials &&
      r.options.seed === current?.options.seed &&
      (r.options.model === current.options.model ||
        (r.options.limit === current.options.limit &&
          ((!r.options.profile && !current.options.profile) ||
            (["E1", "F1"].includes(r.options.profile ?? "") &&
              ["E1", "F1"].includes(current.options.profile ?? ""))))) &&
      r.total === current?.total,
  );
  const first = useRun(user, current?.id ?? "");
  const other = useRun(user, second);
  async function execute(resume?: Run) {
    if (
      controller.current ||
      blocked ||
      !model ||
      (resume && resume.options.model !== model)
    )
      return;
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    notify("");
    compare("");
    update(resume);
    try {
      let r =
        resume ??
        summary.parse(
          await request(
            base,
            "POST",
            { model, category: category || null },
            c.signal,
          ),
        );
      select(r.id);
      update(r);
      while (r.attempted < r.total && !c.signal.aborted) {
        const next = summary.parse(
          await request(
            base + "/" + r.id,
            "POST",
            { offset: r.attempted },
            c.signal,
          ),
        );
        if (next.id !== r.id || next.attempted !== r.attempted + 1)
          throw Error();
        r = next;
        update(r);
        if (r.failure) {
          notify(
            "Paused after " +
              r.failure.replaceAll("_", " ") +
              ". Check runtime before resuming.",
          );
          break;
        }
      }
    } catch (e) {
      notify(
        c.signal.aborted
          ? "Stopped. Refresh history before resuming."
          : e instanceof RequestError && e.status === 403
            ? "Governance denied this run."
            : "Run interrupted. Check service and history.",
      );
    } finally {
      controller.current = null;
      setBusy(false);
      await history.refetch();
      if (resume) void first.refetch();
    }
  }
  async function download(ext: string) {
    try {
      const content = z
        .string()
        .parse(
          await request(
            base +
              "/" +
              current.id +
              "?format=" +
              ext +
              (second ? "&against=" + second : ""),
          ),
        );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([content], { type: "application/octet-stream" }),
      );
      a.download = "aegis-" + current.id + "." + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      notify("Export unavailable. Check access and try again.");
    }
  }
  return (
    <section className="gov-stack benchmark">
      <article className="account-panel bench-card">
        <div className="account-brand">
          <ChartColumn /> Aegis Benchmark v1
        </div>
        <p>
          Development · 90 synthetic cases · 8 categories · One generation per
          case
        </p>
        <div className="account-grid">
          <label>
            Benchmark model
            <select
              disabled={busy || !installed.length}
              value={model ?? ""}
              onChange={(e) => choose(e.target.value)}
            >
              {!model && (
                <option value="" disabled>
                  Select an installed model
                </option>
              )}
              {installed.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Run category
            <select
              value={category}
              disabled={busy}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All categories</option>
              {[
                "procedure",
                "comparison",
                "missing",
                "incorrect",
                "structured",
                "recovery",
                "ambiguity",
                "permission",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </div>
        {blocked && (
          <p role="status">
            Waiting for {loaded.join(", ")} to unload before using {model}. Use
            Check now to refresh availability.
          </p>
        )}
        <div className="gov-actions">
          <button
            className="accent"
            disabled={!model || busy || blocked}
            onClick={() => void execute()}
          >
            Run development benchmark
          </button>
          {busy && (
            <button onClick={() => controller.current?.abort()}>
              Stop benchmark
            </button>
          )}
          {!busy && current && current.attempted < current.total && (
            <button
              disabled={blocked || model !== current.options.model}
              onClick={() => void execute(current)}
            >
              Resume run · {current.options.model}
            </button>
          )}
        </div>
        {busy && (
          <div role="status">
            {progress
              ? progress.attempted + " / " + progress.total
              : "Preparing…"}
            <progress
              aria-label="Benchmark progress"
              value={progress?.attempted ?? 0}
              max={progress?.total ?? 90}
            />
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="gov-line">
          <h2>Run history</h2>
          <button disabled={busy} onClick={() => void history.refetch()}>
            Refresh history
          </button>
        </div>
        {history.isPending ? (
          "Loading runs…"
        ) : history.isError ? (
          <p role="alert">History unavailable. Check benchmark permissions.</p>
        ) : !runs.length ? (
          <p>No development runs yet.</p>
        ) : (
          <>
            <div className="account-grid">
              <label>
                Selected run
                <select
                  value={current.id}
                  disabled={busy}
                  onChange={(e) => {
                    select(e.target.value);
                    compare("");
                  }}
                >
                  {runs.map((r) => (
                    <option key={r.id} value={r.id}>
                      {label(r)}
                    </option>
                  ))}
                </select>
              </label>
              {current.attempted === current.total &&
                (completed.length ? (
                  <label>
                    Compare with
                    <select
                      value={second}
                      disabled={busy}
                      onChange={(e) => compare(e.target.value)}
                    >
                      <option value="">No comparison</option>
                      {completed.map((r) => (
                        <option key={r.id} value={r.id}>
                          {label(r)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <small>Single-model baseline</small>
                ))}
            </div>
            <div className="gov-actions">
              {["json", "csv", "md"].map((ext) => (
                <button
                  disabled={busy}
                  key={ext}
                  onClick={() => void download(ext)}
                >
                  Export {ext.toUpperCase()}
                </button>
              ))}
            </div>
          </>
        )}
      </article>
      {(first.isError || other.isError) && (
        <p role="alert">Results unavailable.</p>
      )}
      {!busy && history.isSuccess && first.isSuccess && (
        <>
          {second && other.isSuccess && (
            <PairSummary data={first.data} previous={other.data} />
          )}
          <div className={second ? "account-grid" : ""}>
            <Scores data={first.data} />
            {second && other.isSuccess && <Scores data={other.data} />}
          </div>
          <Cases
            key={first.data.run.id + second}
            data={first.data}
            previous={second ? other.data : undefined}
          />
        </>
      )}
    </section>
  );
}
