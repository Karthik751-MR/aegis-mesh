import { VisionRun } from "./VisionRun";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { request } from "./account";

const catalog = z.array(
  z.object({
    name: z.string(),
    download_mb: z.number(),
    estimated_mib: z.number(),
    advertised: z.array(z.string()),
    state: z.literal("research_only"),
    measured_mib: z.null(),
  }),
);
const sample = z.object({
  diagram: z.object({
    question: z.string(),
    effect: z.enum(["none", "covered", "partial", "dim"]),
    shapes: z.array(
      z.object({
        kind: z.enum([
          "square",
          "circle",
          "triangle",
          "calculator",
          "notebook",
        ]),
        x: z.number(),
        y: z.number(),
        color: z.enum(["blue", "red", "green"]),
        rotation: z.number(),
      }),
    ),
  }),
  simulated: z.object({ answer: z.string(), abstain: z.boolean() }),
  verdict: z.string(),
});
function Diagram({ result }: { result: z.infer<typeof sample> }) {
  const { diagram: d } = result;
  return (
    <div>
      <svg
        role="img"
        aria-label="Synthetic shape diagram"
        viewBox="0 0 320 180"
        style={{
          width: "100%",
          maxWidth: 320,
          height: "auto",
          background: "white",
          borderRadius: 8,
        }}
      >
        {d.shapes.map((s, i) => (
          <g
            key={i}
            transform={`translate(${s.x} ${s.y}) rotate(${s.rotation})`}
            fill={s.color}
          >
            {s.kind === "calculator" ? (
              <>
                <rect x={-25} y={-36} width={50} height={72} rx={6} />
                <path
                  fill="white"
                  d="M-18 -29h36v15h-36z M-18 -6h9v8h-9z M-4 -6h9v8h-9z M10 -6h9v8h-9z M-18 7h9v8h-9z M-4 7h9v8h-9z M10 7h9v21h-9z M-18 20h23v8h-23z"
                />
              </>
            ) : s.kind === "notebook" ? (
              <>
                <rect x={-28} y={-36} width={56} height={72} rx={4} />
                <path
                  stroke="white"
                  strokeWidth={3}
                  d="M-17 -36v72 M-7 -18h25 M-7 -9h25 M-7 0h25"
                />
              </>
            ) : s.kind === "circle" ? (
              <circle r={20} />
            ) : s.kind === "square" ? (
              <rect x={-20} y={-20} width={40} height={40} />
            ) : (
              <path d="M0 -20 L20 20 H-20 Z" />
            )}
          </g>
        ))}
        {(d.effect === "covered" || d.effect === "partial") && (
          <rect
            x={d.shapes[0].x - (d.effect === "covered" ? 24 : 5)}
            y={35}
            width={48}
            height={110}
            fill="gray"
          />
        )}
        {d.effect === "dim" && <rect width={320} height={180} opacity={0.88} />}
      </svg>
      <p>{d.question}</p>
      <p role="status">
        Simulated response · {result.simulated.answer} · Evaluator verdict ·{" "}
        {result.verdict}
      </p>
    </div>
  );
}
export function VisionCatalog({
  user,
  admin,
}: {
  user: string;
  admin: boolean;
}) {
  const [open, setOpen] = useState(false),
    [index, select] = useState(0);
  const models = useQuery({
    queryKey: ["private", user, "vision-catalog"],
    enabled: open,
    retry: false,
    queryFn: async ({ signal }) =>
      catalog.parse(
        await request("/ai/vision/catalog", "GET", undefined, signal),
      ),
  });
  const demo = useQuery({
    queryKey: ["private", user, "vision-diagram", index],
    enabled: open && admin,
    retry: false,
    queryFn: async ({ signal }) =>
      sample.parse(
        await request("/ai/vision/diagram/" + index, "GET", undefined, signal),
      ),
  });
  return (
    <details
      className="account-panel"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary style={{ cursor: "pointer", fontWeight: 650 }}>
        Vision readiness · Synthetic diagrams only
      </summary>
      <p>
        Approved Qwen 2.5 models accept text and constrained JSON only. Camera
        preview never grants image inference.
      </p>
      <h3>Ollama model specifications</h3>
      <p>
        Only the 2B model is eligible for local evaluation. Memory figures below
        are planning estimates including working space.
      </p>
      {models.isError ? (
        <p>Catalog unavailable.</p>
      ) : (
        models.data?.map((m) => (
          <div
            key={m.name}
            style={{ overflowWrap: "anywhere", paddingBlock: 8 }}
          >
            <strong>{m.name}</strong>
            <p>
              {m.download_mb / 1000} GB download · ~
              {(m.estimated_mib / 1024).toFixed(1)} GiB estimated ·{" "}
              {m.advertised.map((v) => v.replaceAll("_", " ")).join(" · ")}
            </p>
          </div>
        ))
      )}
      {admin && (
        <>
          <h3>Diagram v1 · Synthetic evaluation</h3>
          <p>
            The test stub always answers “circle”. Explore correct and
            deliberately incorrect responses. This example runs without a model.
          </p>
          <label>
            Development example{" "}
            <select value={index} onChange={(e) => select(+e.target.value)}>
              {Array.from({ length: 21 }, (_, i) => (
                <option key={i} value={i}>
                  Diagram {i + 1}
                </option>
              ))}
            </select>
          </label>
          {demo.isError ? (
            <p>Evaluation unavailable.</p>
          ) : (
            demo.data && <Diagram result={demo.data} />
          )}
          {open && demo.data && (
            <VisionRun key={user + ":" + index} user={user} index={index} />
          )}
        </>
      )}
    </details>
  );
}
