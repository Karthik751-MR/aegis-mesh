import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import { request, type Profile } from "./account";

export const policy = z.object({
  rule: z.object({
    action: z.string(),
    module: z.string(),
    name: z.string(),
    description: z.string(),
    resource: z.string(),
    permission: z.string(),
    roles: z.array(z.string()),
    approval: z.boolean(),
    consent: z.boolean(),
    available: z.boolean(),
    editable: z.boolean(),
    prohibited: z.boolean(),
  }),
  version: z.number(),
  enabled: z.boolean(),
  max_count: z.number(),
});
export type Policy = z.infer<typeof policy>;
const verdict = z.object({
  decision: z.enum(["ALLOW", "DENY", "REQUIRE_APPROVAL", "REQUIRE_CONSENT"]),
  reason: z.string(),
  explanation: z.string(),
  requirements: z.array(z.string()),
});
export const simulation = z.object({
  synthetic: z.literal(true),
  executed: z.literal(false),
  policy,
  verdict,
});
export const ticket = z.object({
  id: z.uuid(),
  actor_id: z.uuid(),
  reviewer_id: z.uuid().nullable(),
  action: z.string(),
  module: z.string(),
  purpose: z.string(),
  resource: z.string(),
  resource_id: z.uuid(),
  resource_version: z.number(),
  policy_version: z.number(),
  reversible: z.boolean(),
  sensitivity: z.string(),
  permission: z.string(),
  state: z.enum([
    "PENDING",
    "CONSENTED",
    "APPROVED",
    "INVALIDATED",
    "EXPIRED",
    "CANCELLED",
    "REJECTED",
    "CONSUMED",
  ]),
  consent: z.string().nullable(),
  mode: z.string().nullable(),
  current_session: z.boolean(),
  expires_at: z.iso.datetime(),
  consent_created_at: z.iso.datetime().nullable(),
  revoked_at: z.iso.datetime().nullable(),
  verdict,
});
export type Ticket = z.infer<typeof ticket>;
export const audit = z.object({
  id: z.uuid(),
  actor_id: z.uuid(),
  action: z.string(),
  kind: z.string(),
  decision: z.string(),
  reason: z.string(),
  correlation_id: z.uuid(),
  policy_version: z.number(),
  created_at: z.iso.datetime(),
});
export const skill = z.object({
  skill_id: z.uuid(),
  name: z.string(),
  revision: z.number(),
});
export function useList<T>(user: Profile, path: string, schema: z.ZodType<T>) {
  return useQuery({
    queryKey: ["private", user.id, "governance", path],
    retry: false,
    refetchInterval:
      path.startsWith("/governance/requests") ||
      path.startsWith("/governance/consents")
        ? 15000
        : false,
    queryFn: async ({ signal }) =>
      z.array(schema).parse(await request(path, "GET", undefined, signal)),
  });
}
export const date = (value: string) => new Date(value).toLocaleString();
