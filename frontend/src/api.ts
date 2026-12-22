import { z } from "zod";
const moduleSchema = z.object({
  id: z.enum(["core", "ghost", "rewind", "echo"]),
  status: z.enum(["partial", "planned", "unavailable"]),
  available: z.array(z.string()),
});
export type Module = z.infer<typeof moduleSchema>;
const directory = z
  .array(moduleSchema)
  .length(4)
  .refine((rows) => new Set(rows.map((r) => r.id)).size === 4);
const info = z.object({
  name: z.literal("Aegis Mesh"),
  version: z.string().min(1),
  phase: z.number().int().positive(),
  milestone: z.string().min(1).optional(),
});
const health = z.object({ status: z.literal("ok") });
export const config = {
  base: (import.meta.env.VITE_API_BASE || "/api/v1").replace(/\/$/, ""),
  timeout: 3000,
  poll: 5000,
};
export class InvalidResponse extends Error {}
async function get<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal) {
  const response = await fetch(config.base + path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(config.timeout)]),
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("API unavailable");
  const result = schema.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new InvalidResponse();
  return result.data;
}
export const statusQuery = {
  queryKey: ["workspace"],
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    await get("/health", health, signal);
    const [app, modules] = await Promise.all([
      get("/info", info, signal),
      get("/modules", directory, signal),
    ]);
    return { app, modules };
  },
  retry: (count: number, error: Error) =>
    count < 1 && !(error instanceof InvalidResponse),
  retryDelay: 400,
  refetchInterval: config.poll,
  networkMode: "always" as const,
};

const readiness = z
  .discriminatedUnion("database", [
    z.object({
      database: z.literal("connected"),
      ready: z.boolean(),
      schema_status: z.enum(["current", "mismatch"]),
    }),
    z.object({
      database: z.enum(["unconfigured", "unavailable"]),
      ready: z.literal(false),
      schema_status: z.literal("unknown"),
    }),
  ])
  .refine((row) => row.ready === (row.schema_status === "current"));
export const readinessQuery = {
  queryKey: ["persistence"],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    get("/readiness", readiness, signal),
  retry: false,
  refetchInterval: config.poll,
};
