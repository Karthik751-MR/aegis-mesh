import { VisionCatalog } from "./VisionCatalog";
import { Benchmark } from "./Benchmark";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Cpu, HardDrive, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { request, RequestError, type Profile } from "./account";
import { isFixture, status, useRuntime, SwitchStatus } from "./Runtime";
const number = z.number().nonnegative().nullable();
const diagnostics = z.object({
  model: z.string().nullish(),
  residency: z.enum(["CPU", "GPU", "mixed", "unloaded", "unknown"]),
  model_vram_bytes: number,
  hardware: z.object({
    gpu: z.string().nullable(),
    driver: z.string().nullable(),
    free_mib: number,
    total_mib: number,
    used_mib: number,
    gpu_percent: number,
    cpu_percent: number,
    ram_available_mib: number,
  }),
});
const answer = z.object({
  request_id: z.uuid(),
  output: z.string().min(1),
  reason: z.string().nullable(),
  elapsed_ms: z.number(),
  tokens_per_second: number,
  input_tokens: number,
  output_tokens: number,
  load_ms: number,
  first_token_ms: number,
  generation_ms: number,
});
function problem(e: unknown) {
  if (e instanceof RequestError) {
    if ([401, 403].includes(e.status))
      return "Access denied. Check your session and policy permissions.";
    if (e.code === "model_in_use")
      return "Another model is active. Wait for idle unloading before switching.";
    if (e.status === 429)
      return "Inference busy. Wait for the current generation to finish.";
    if (e.status === 422 || e.status === 413)
      return "Input or output exceeds the approved limits.";
    if (e.status === 504)
      return "Generation timed out. Check model loading and memory.";
    switch (e.code) {
      case "ai_disabled":
        return "Local inference is disabled.";
      case "model_missing":
        return "Approved model missing. Ask the local administrator.";
      case "model_unapproved":
        return "The installed model does not match the approved digest.";
      case "runtime_offline":
        return "Runtime offline. Check the local Ollama service.";
      case "insufficient_memory":
        return "Insufficient memory for this model.";
      case "model_load_failed":
        return "The model could not load.";
    }
  }
  return "Provider communication failed. Check the backend and retry.";
}
function value(n: number | null, units = "") {
  return n === null
    ? "Unavailable"
    : n.toLocaleString(undefined, { maximumFractionDigits: 2 }) + units;
}
function Metrics({ data }: { data: z.infer<typeof diagnostics> }) {
  const h = data.hardware;
  return (
    <>
      <p>
        {h.gpu ?? "GPU metrics unavailable"} {h.driver && " · " + h.driver}
      </p>
      <dl>
        {[
          ["Loaded model", data.model ?? "—"],
          ["Residency", data.residency === "CPU" ? "CPU only" : data.residency],
          [
            "Model VRAM",
            value(
              data.model_vram_bytes === null
                ? null
                : data.model_vram_bytes / 1048576,
              " MiB",
            ),
          ],
          [
            "VRAM used / total",
            value(h.used_mib) + " / " + value(h.total_mib, " MiB"),
          ],
          ["Free VRAM", value(h.free_mib, " MiB")],
          ["GPU activity", value(h.gpu_percent, "%")],
          ["CPU activity", value(h.cpu_percent, "%")],
          ["Available RAM", value(h.ram_available_mib, " MiB")],
        ].map(([k, v]) => (
          <div className="gov-line" key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <small>System-wide activity at the last check.</small>
    </>
  );
}
function Verify({
  info,
  refresh,
}: {
  info: z.infer<typeof status>;
  refresh: () => void;
}) {
  const [selected, select] = useState("qwen2.5:0.5b");
  const blocked = info.models.some((m) => m.loaded && m.name !== selected);
  const available = info.models.some((m) => m.name === selected);
  const [text, setText] = useState(
    "Which planet is called the Red Planet? Answer with only the planet name.",
  );
  const [output, setOutput] = useState<z.infer<typeof answer>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function run() {
    if (controller.current || blocked || !available) return;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setError("");
    setOutput(undefined);
    try {
      const result = await request(
        "/ai/generate",
        "POST",
        { text, model: selected },
        current.signal,
      );
      if (!current.signal.aborted) setOutput(answer.parse(result));
    } catch (e) {
      setError(current.signal.aborted ? "Generation cancelled." : problem(e));
    } finally {
      controller.current = null;
      setBusy(false);
      if (!current.signal.aborted) refresh();
    }
  }
  return (
    <article className="account-panel">
      <div className="account-brand">
        <ShieldCheck /> Inference verification
      </div>
      <p>
        Use synthetic text only. Keep credentials, personal data and private
        documents out of prompts.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label>
          Approved model
          <select
            disabled={busy}
            value={available ? selected : ""}
            onChange={(e) => {
              select(e.target.value);
              setOutput(undefined);
              setError("");
            }}
          >
            {!available && (
              <option disabled value="">
                Select an installed model
              </option>
            )}
            {info.models.map((m) => (
              <option key={m.name}>{m.name}</option>
            ))}
          </select>
        </label>
        {available && (
          <SwitchStatus requested={selected} models={info.models} busy={busy} />
        )}
        <label>
          Synthetic prompt
          <textarea
            disabled={busy}
            value={text}
            rows={4}
            maxLength={info.input_limit}
            onChange={(e) => {
              setText(e.target.value);
              setOutput(undefined);
              setError("");
            }}
          />
        </label>
        <small>
          {text.length} / {info.input_limit} characters · Up to{" "}
          {info.output_limit} output tokens
        </small>
        <div className="gov-actions">
          <button
            className="accent"
            disabled={blocked || !available || !text.trim() || busy}
          >
            {busy ? "Generating…" : "Run inference"}
          </button>
          {busy && (
            <button type="button" onClick={() => controller.current?.abort()}>
              Cancel generation
            </button>
          )}
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {output && (
        <section aria-live="polite" className="gov-next">
          <h2>Untrusted model output</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{output.output}</p>
          <small>
            {value(output.elapsed_ms, " ms")} elapsed ·{" "}
            {value(output.tokens_per_second, " tokens/s")}
          </small>
          <small>
            Input {value(output.input_tokens)} · Output{" "}
            {value(output.output_tokens)} ·{" "}
            {output.reason ?? "Completion reason unavailable"}
          </small>
          <small>
            Load {value(output.load_ms, " ms")} · First text{" "}
            {value(output.first_token_ms, " ms")} · Generation{" "}
            {value(output.generation_ms, " ms")}
          </small>
          <small>Request {output.request_id}</small>
        </section>
      )}
    </article>
  );
}
export function Models({ user }: { user: Profile }) {
  const allowed = user.permissions.includes("ai.view");
  const admin = user.permissions.includes("ai.diagnostics");
  const generate = user.permissions.includes("ai.generate");
  const overview = useRuntime(user);
  const hardware = useQuery({
    queryKey: ["private", user.id, "ai", "diagnostics"],
    enabled: allowed && admin && overview.isSuccess,
    retry: false,
    refetchInterval: 15000,
    queryFn: async ({ signal }) =>
      diagnostics.parse(
        await request("/ai/diagnostics", "GET", undefined, signal),
      ),
  });
  function refresh() {
    void overview.refetch();
    if (admin && overview.isSuccess) void hardware.refetch();
  }
  const info = overview.isSuccess ? overview.data : null;
  return (
    <section className="account-view governance models">
      <div className="heading">
        <h1>Model Management</h1>
        {allowed && (
          <button disabled={overview.isFetching} onClick={refresh}>
            Check now
          </button>
        )}
      </div>
      {!allowed ? (
        <p>Model access requires permission.</p>
      ) : (
        <div className="gov-stack">
          <article className="account-panel gov-intro">
            <div className="gov-line">
              <h2>Local runtime · Ollama</h2>
              <strong
                className={
                  "gov-status " +
                  (info ? "good" : overview.isPending ? "pending" : "blocked")
                }
              >
                {info
                  ? "Connected"
                  : overview.isPending
                    ? "Checking…"
                    : "Unavailable"}
              </strong>
            </div>
            {overview.isError && <p role="alert">{problem(overview.error)}</p>}
            {info && (
              <p>
                {isFixture(info.version) ||
                info.models.some((m) => isFixture(m.digest))
                  ? "Synthetic runtime fixture"
                  : "Version " + info.version}{" "}
                · {info.context} context tokens · Local only
              </p>
            )}
            <small>
              Last successful check ·{" "}
              {overview.data
                ? new Date(overview.data.checked_at).toLocaleString()
                : "Unavailable"}
            </small>
          </article>
          {info && (
            <div className="account-grid">
              <div className="gov-stack">
                <article className="account-panel">
                  <div className="account-brand">
                    <HardDrive /> Approved models
                  </div>
                  {!info.models.length && (
                    <p>
                      No approved model installed. Ask your local administrator
                      to install the verification model.
                    </p>
                  )}
                  {info.models.map((m) => (
                    <div key={m.digest}>
                      <h2>{m.name}</h2>
                      <p>
                        {m.loaded ? "Loaded" : "Unloaded"} ·{" "}
                        {value(m.size_bytes / 1e6, " MB")} · {m.parameters} ·{" "}
                        {m.quantization}
                      </p>
                      <p>
                        {m.name === "qwen2.5:7b"
                          ? "Larger research candidate · Allow memory for weights and runtime buffers. Verify every proposal."
                          : "Default · Lightweight verification. Limited accuracy on multi-step tasks."}
                      </p>
                      <small>
                        Qwen2 · Apache 2.0 ·{" "}
                        {isFixture(m.digest)
                          ? "Synthetic model fixture"
                          : "SHA-256 · " + m.digest}
                      </small>
                      <div className="gov-line">
                        {m.capabilities.map((c) => (
                          <span className="gov-status pending" key={c}>
                            {c.replaceAll("_", " ")}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </article>
              </div>
              {generate && info.models.length > 0 ? (
                <Verify info={info} refresh={refresh} />
              ) : (
                <article className="account-panel">
                  <div className="account-brand">
                    <Activity /> Inference verification
                  </div>
                  <p>
                    {generate
                      ? "An approved model is required."
                      : "Inference requires operator or administrator permission."}
                  </p>
                </article>
              )}
              {admin ? (
                <article className="account-panel hardware">
                  <div className="account-brand">
                    <Cpu /> Hardware diagnostics
                  </div>
                  {hardware.isPending ? (
                    "Checking hardware…"
                  ) : hardware.isError ? (
                    <p role="alert">{problem(hardware.error)}</p>
                  ) : (
                    <Metrics data={hardware.data} />
                  )}
                </article>
              ) : (
                <small>
                  Hardware diagnostics require administrator permission.
                </small>
              )}
            </div>
          )}
          <VisionCatalog
            user={user.id}
            admin={admin && user.permissions.includes("ai.benchmark")}
          />
          {admin && user.permissions.includes("ai.benchmark") && (
            <Benchmark
              key={user.id}
              user={user.id}
              loaded={info?.models.filter((m) => m.loaded).map((m) => m.name)}
              models={info?.models.map((m) => m.name)}
            />
          )}
        </div>
      )}
    </section>
  );
}
