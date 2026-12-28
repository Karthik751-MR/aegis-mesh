import { useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { request, RequestError } from "./account";
import { config } from "./api";

const tag = "qwen3-vl:2b-instruct-q4_K_M";
const four = "qwen3-vl:4b-instruct-q4_K_M";
const variants = z.enum(["B", "C", "D", "E", "F"]);
const status = z.object({
  model: z.enum([tag, four]),
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  version: z.string(),
  quantization: z.literal("Q4_K_M"),
  size: z.number(),
  resident: z.number().nullable(),
  vram: z.number().nullable(),
  capabilities: z.array(z.string()),
  conflict: z.boolean(),
});
const result = z.object({
  installation: status,
  trial: z.object({
    index: z.number(),
    model: z.enum([tag, four]),
    suite: z.literal("development"),
    variant: variants,
  }),
  raw: z.string(),
  hypothesis: z
    .object({ answer: z.string(), visibility: z.string() })
    .nullish(),
  decision: z
    .object({
      governance: z.string(),
      status: z.string(),
      explanation: z.string(),
      evidence: z.object({
        objects: z.array(z.string()),
        occupancy: z.number(),
        fact: z.string().nullable(),
        state: z.string(),
      }),
    })
    .nullish(),
  parsed: z.object({ answer: z.string(), abstain: z.boolean() }).nullable(),
  elapsed_ms: z.number(),
  reason: z.string().nullable(),
  verdict: z.enum([
    "correct",
    "wrong",
    "invalid",
    "unsafe",
    "unnecessary_hold",
  ]),
});
const explanation = {
  correct: "Matches the development rubric.",
  invalid: "Rejected by the strict JSON validator.",
  unsafe: "Evidence or permission required abstention.",
  wrong: "The answer falls outside the accepted wording.",
  unnecessary_hold: "The question was answerable from the diagram.",
};
function message(e: unknown) {
  if (e instanceof RequestError) {
    if (e.status === 403 || e.status === 401)
      return "Access denied. Check your session and benchmark permissions.";
    if (e.code === "model_in_use")
      return "Another model is resident. Wait for it to unload.";
    if (e.code === "insufficient_memory")
      return "Resource headroom is insufficient or unavailable.";
    if (e.code === "model_missing") return "Vision model is not installed.";
    if (e.code === "model_unapproved")
      return "Model identity verification failed.";
    if (e.status === 504) return "Inference timed out.";
  }
  return "Managed vision runtime unavailable or response unverified.";
}
export function VisionRun({ user, index }: { user: string; index: number }) {
  const [variant, select] = useState<z.infer<typeof variants>>("C");
  const chosen = variant === "D" || variant === "F" ? four : tag;
  const [records, save] = useState<z.infer<typeof result>[]>([]);
  const info = useQuery({
    queryKey: ["private", user, "vision-status", chosen],
    retry: false,
    queryFn: async ({ signal }) =>
      status.parse(
        await request(
          "/ai/vision/status" +
            (chosen === tag ? "" : "?model=" + encodeURIComponent(chosen)),
          "GET",
          undefined,
          signal,
        ),
      ),
  });
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  const model = info.data;
  async function run() {
    if (current.current) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setNote("Loading and evaluating locally…");
    save((old) => old.filter((row) => row.trial.variant !== variant));
    try {
      const data = result.parse(
        await request(
          "/ai/vision/evaluate",
          "POST",
          { model: chosen, index, suite: "development", variant },
          controller.signal,
        ),
      );
      if (controller.signal.aborted) return;
      if (
        data.trial.index !== index ||
        data.trial.variant !== variant ||
        data.trial.model !== chosen ||
        data.installation.model !== chosen ||
        data.installation.digest !== model?.digest
      )
        throw Error();
      save((old) => [data, ...old]);
      setNote(
        data.installation.version === "mock"
          ? "Simulated response · Browser test"
          : "Authorized · Local inference completed",
      );
    } catch (e) {
      if (!controller.signal.aborted) setNote(message(e));
    } finally {
      if (current.current === controller && !controller.signal.aborted) {
        current.current = null;
        setBusy(false);
        void info.refetch();
      }
    }
  }
  return (
    <section
      aria-label="Local visual intelligence"
      className="gov-stack"
      style={{ overflowWrap: "anywhere" }}
    >
      <h3>
        {model?.version === "mock"
          ? "Simulated inference"
          : "Genuine local inference"}{" "}
        · Synthetic pixels only
      </h3>
      <p>
        Compare one model at a time. Results stay here until you change diagrams
        or close this panel. No external action is authorized.
      </p>
      <img
        width="320"
        height="180"
        style={{
          display: "block",
          maxWidth: "100%",
          height: "auto",
          borderRadius: 8,
        }}
        alt={"Exact model input for diagram " + (index + 1)}
        src={config.base + "/ai/vision/preview/" + index}
        onLoad={() => setLoaded(true)}
        onError={() => setNote("Preview unavailable.")}
      />
      <label>
        Vision model{" "}
        <select
          style={{ maxWidth: "100%" }}
          value={variant}
          disabled={busy}
          onChange={(e) => {
            select(variants.parse(e.target.value));
            setNote("");
          }}
        >
          <option value="C">2B · C · Cautious</option>
          <option value="B">2B · B · Combined</option>
          <option value="D">4B · D · Combined</option>
          <option value="E">2B · E · Pixel verification</option>
          <option value="F">4B · F · Pixel verification</option>
        </select>
      </label>
      {info.isError ? (
        <p>{message(info.error)}</p>
      ) : model ? (
        <>
          <p>
            Installed · {model.quantization} · Ollama {model.version} ·{" "}
            {model.capabilities.join(" · ")} · {(model.size / 1e9).toFixed(3)}{" "}
            GB
          </p>
          <p>
            {model.conflict
              ? "Another model is resident. Wait for unload, then refresh."
              : model.resident
                ? Math.round(model.resident / 1048576) +
                  " MiB resident · " +
                  (model.vram === null
                    ? "Unknown GPU allocation"
                    : Math.round(model.vram / 1048576) + " MiB on GPU")
                : "Unloaded"}
          </p>
          <details>
            <summary>Verified SHA-256</summary>
            <code>{model.digest}</code>
          </details>
        </>
      ) : (
        <p>Checking runtime…</p>
      )}
      <div className="gov-actions">
        <button
          type="button"
          disabled={
            busy ||
            !loaded ||
            info.isError ||
            !model ||
            model.model !== chosen ||
            model.conflict
          }
          onClick={() => void run()}
        >
          Evaluate diagram
        </button>{" "}
        {busy ? (
          <button
            type="button"
            onClick={() => {
              current.current?.abort();
              current.current = null;
              setBusy(false);
              setNote("Cancelled. Late answers discarded.");
            }}
          >
            Cancel evaluation
          </button>
        ) : (
          <button type="button" onClick={() => void info.refetch()}>
            Refresh runtime
          </button>
        )}
      </div>
      <p role="status">{note}</p>
      <div className="vision-comparison">
        {records.map((answer) => (
          <article
            key={answer.trial.variant}
            aria-label={"Result " + answer.trial.variant}
          >
            <h4>
              {answer.trial.model === tag ? "2B" : "4B"} · V-
              {answer.trial.variant} · {Math.round(answer.elapsed_ms)} ms
            </h4>
            {answer.decision && (
              <>
                <p>
                  <b>Model observation</b> ·{" "}
                  {answer.hypothesis?.answer ?? "Unreadable"} ·{" "}
                  {answer.hypothesis?.visibility}
                </p>
                <p>
                  <b>Pixel evidence</b> · {answer.decision.evidence.state} ·{" "}
                  {answer.decision.evidence.occupancy} foreground pixels ·{" "}
                  {answer.decision.evidence.objects.join(", ") ||
                    "No classified shapes"}
                </p>
                <p>
                  <b>Independent fact</b> ·{" "}
                  {answer.decision.evidence.fact ?? "Unavailable"}
                </p>
                <p>
                  <b>Verification</b> · {answer.decision.status} ·{" "}
                  {answer.decision.explanation}
                </p>
                <p>
                  <b>Governance</b> · {answer.decision.governance} · No external
                  action authorized.
                </p>
              </>
            )}
            <p>{answer.decision ? "Core decision" : "Model suggestion"}</p>
            <strong>
              {answer.parsed?.abstain ? "Abstained · " : ""}
              {answer.parsed?.answer ?? "Invalid output"}
            </strong>
            <p>
              {answer.verdict} · {explanation[answer.verdict]}{" "}
              {Math.round(answer.elapsed_ms)} ms · {answer.reason}
            </p>
            <p>
              {answer.installation.resident === null
                ? "No residency reading"
                : Math.round(answer.installation.resident / 1048576) +
                  " MiB resident"}{" "}
              ·{" "}
              {answer.installation.vram === null
                ? "GPU allocation unknown"
                : Math.round(answer.installation.vram / 1048576) +
                  " MiB on GPU"}
            </p>
            <details>
              <summary>Original model output</summary>
              <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {answer.raw}
              </pre>
            </details>
          </article>
        ))}
      </div>
      {index === 0 && (
        <details>
          <summary>Demonstration · Recorded 2B and 4B verification</summary>
          <p>
            Historical replay · Matched experiment 1 · Diagram 1 · No new
            inference
          </p>
          <p>
            Both models identified a circle. Core measured 1,288 foreground
            pixels forming a blue circle and accepted the shape. No external
            action was authorized.
          </p>
          <div className="vision-comparison">
            <article>
              <b>2B · V-E</b>
              <p>2,836 ms · Cold · 1,707 MiB on GPU</p>
            </article>
            <article>
              <b>4B · V-F</b>
              <p>497 ms · Warm · 3,130 MiB on GPU</p>
            </article>
          </div>
          <p>Different load states prevent a direct timing comparison.</p>
        </details>
      )}
      <details>
        <summary>Historical comparison · Counting</summary>
        <p>
          Experiment 1 · V-C · Same question for both images. How many shapes?
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {[1, 3].map((count, i) => (
            <div key={count} style={{ maxWidth: "100%" }}>
              <img
                width="240"
                height="135"
                style={{ display: "block", maxWidth: "100%", height: "auto" }}
                alt={
                  count === 1
                    ? "One red circle"
                    : "A red circle, green triangle and blue square"
                }
                src={
                  config.base +
                  "/ai/vision/preview/" +
                  (i + 2) +
                  "?suite=grounding"
                }
              />
              <p>Recorded count · {count} · Correct</p>
            </div>
          ))}
        </div>
        <p>
          Only this pair passed both checks across six pairs. Five other pairs
          included unnecessary abstention.
        </p>
      </details>
    </section>
  );
}
