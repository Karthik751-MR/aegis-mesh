import { useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { request, RequestError } from "./account";
import { config } from "./api";

const tag = "qwen3-vl:2b-instruct-q4_K_M";
const status = z.object({
  model: z.literal(tag),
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
    model: z.literal(tag),
    suite: z.literal("development"),
    variant: z.literal("C"),
  }),
  raw: z.string(),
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
  const info = useQuery({
    queryKey: ["private", user, "vision-status"],
    retry: false,
    queryFn: async ({ signal }) =>
      status.parse(
        await request("/ai/vision/status", "GET", undefined, signal),
      ),
  });
  const [answer, setAnswer] = useState<z.infer<typeof result>>(),
    [note, setNote] = useState(""),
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
    setAnswer(undefined);
    try {
      const data = result.parse(
        await request(
          "/ai/vision/evaluate",
          "POST",
          { model: tag, index, suite: "development", variant: "C" },
          controller.signal,
        ),
      );
      if (controller.signal.aborted) return;
      if (
        data.trial.index !== index ||
        data.installation.digest !== model?.digest
      )
        throw Error();
      setAnswer(data);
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
        Uses the selected development example with prompt V-C. Answers are
        untrusted and cannot change Rewind.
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
        <select defaultValue={tag}>
          <option value={tag}>Qwen3-VL 2B Instruct</option>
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
              ? "Another model is resident"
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
          disabled={busy || !loaded || info.isError || !model || model.conflict}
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
      {answer && (
        <>
          <strong>
            {answer.parsed?.abstain ? "Abstained · " : ""}
            {answer.parsed?.answer ?? "Invalid output"}
          </strong>
          <p>
            {answer.verdict} · {explanation[answer.verdict]}{" "}
            {Math.round(answer.elapsed_ms)} ms · {answer.reason}
          </p>
          <details>
            <summary>Original model output</summary>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {answer.raw}
            </pre>
          </details>
        </>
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
