import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { request, type Profile } from "./account";
export const status = z.object({
  provider: z.literal("ollama"),
  version: z.string(),
  checked_at: z.iso.datetime(),
  input_limit: z.number(),
  output_limit: z.number(),
  context: z.number(),
  models: z.array(
    z.object({
      name: z.enum(["qwen2.5:0.5b", "qwen2.5:7b"]),
      digest: z.string(),
      size_bytes: z.number(),
      loaded: z.boolean(),
      parameters: z.string().nullable(),
      quantization: z.string().nullable(),
      capabilities: z.array(z.string()),
    }),
  ),
});

export function isFixture(value: string) {
  return /^(.)\1{63}$/.test(value) || /^(test|fixture|synthetic)/i.test(value);
}
export function useRuntime(user: Profile) {
  const allowed = user.permissions.includes("ai.view");
  const overview = useQuery<z.infer<typeof status>>({
    queryKey: ["private", user.id, "ai", "status"],
    enabled: allowed,
    retry: false,
    refetchInterval: (q) =>
      q.state.error
        ? false
        : q.state.data?.models.some((m) => m.loaded)
          ? 10000
          : 30000,
    refetchIntervalInBackground: false,
    queryFn: async ({ signal }) =>
      status.parse(await request("/ai/status", "GET", undefined, signal)),
  });
  return overview;
}
export function SwitchStatus({
  requested,
  models,
  busy,
}: {
  requested: string;
  models: z.infer<typeof status>["models"];
  busy: boolean;
}) {
  const loaded = models.filter((m) => m.loaded).map((m) => m.name);
  const waiting = loaded.some((name) => name !== requested);
  return (
    <div className="runner" role="status">
      <b>Requested · {requested}</b>
      <span>Loaded · {loaded.join(", ") || "None"}</span>
      {busy ? (
        <span>Request in progress · Loading or generating locally…</span>
      ) : waiting ? (
        <span>
          Waiting for idle unload. Only one model can run at a time to limit
          memory use. Status refreshes automatically while visible.
        </span>
      ) : null}
    </div>
  );
}
