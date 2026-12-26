import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { z } from "zod";
import { config } from "./api";

const profile = z.object({
  id: z.uuid(),
  email: z.string(),
  email_verified: z.literal(false),
  display_name: z.string(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
});
export type Profile = z.infer<typeof profile>;
const key = ["identity"];
const channel =
  typeof window.BroadcastChannel === "function"
    ? new BroadcastChannel("aegis-identity")
    : null;

export class RequestError extends Error {
  constructor(
    public status: number,
    public code?: string,
  ) {
    super("Account request failed");
  }
}

export async function request(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
) {
  const timer = AbortSignal.timeout(
    path.startsWith("/ai/") && method === "POST" ? 125000 : 8000,
  );
  const response = await fetch(config.base + path, {
    method,
    credentials: "include",
    cache: "no-store",
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timer]) : timer,
    headers:
      method === "GET"
        ? {}
        : { "Content-Type": "application/json", "X-Aegis-CSRF": "1" },
    body:
      body instanceof File
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
  });
  if (!response.ok) {
    const error = path.startsWith("/ai/")
      ? z
          .object({ code: z.string() })
          .safeParse(await response.json().catch(() => null))
      : null;
    throw new RequestError(response.status, error?.data?.code);
  }
  return response.status === 204 ? null : ((await response.json()) as unknown);
}

export function useIdentity(enabled: boolean, connecting: boolean) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    enabled,
    retry: false,
    refetchInterval: 15000,
    queryFn: async ({ signal }) => {
      try {
        return {
          user: profile
            .nullable()
            .parse(await request("/auth/me", "GET", undefined, signal)),
          expired: false,
        };
      } catch (error) {
        if (error instanceof RequestError && error.status === 401)
          return { user: null, expired: true };
        throw error;
      }
    },
  });
  useEffect(() => {
    const reset = () => {
      client.removeQueries({ queryKey: ["private"] });
      void client.resetQueries({ queryKey: key });
    };
    channel?.addEventListener("message", reset);
    return () => channel?.removeEventListener("message", reset);
  }, [client]);
  useEffect(() => {
    if (!enabled) void client.resetQueries({ queryKey: key });
    if (!query.data?.user || !enabled || query.isError)
      client.removeQueries({ queryKey: ["private"] });
  }, [client, enabled, query.data?.user, query.isError]);
  async function refresh(broadcast = true) {
    if (broadcast) channel?.postMessage("changed");
    await client.cancelQueries({ queryKey: key });
    const updated = await query.refetch();
    if (!updated.data?.user || updated.data.user.id !== query.data?.user?.id)
      client.removeQueries({ queryKey: ["private"] });
    else await client.invalidateQueries({ queryKey: ["private"] });
  }
  return {
    user: enabled && query.isSuccess ? query.data.user : null,
    expired: query.data?.expired,
    pending: connecting || query.isPending,
    error: !connecting && (!enabled || query.isError),
    refresh,
  };
}
export type Identity = ReturnType<typeof useIdentity>;
export const privatePaths = [
  "/dashboard",
  "/account",
  "/security",
  "/admin",
  "/skills",
  "/governance",
  "/models",
  "/rewind",
  "/recovery",
];
export function destination(search: string) {
  const next = new URLSearchParams(search).get("next");
  return next && privatePaths.includes(next) ? next : "/dashboard";
}

export function message(error: unknown) {
  if (error instanceof RequestError) {
    switch (error.status) {
      case 401:
        return "Sign-in failed. Check your email and password.";
      case 403:
        return "Access denied. Check your credentials and browser origin.";
      case 409:
        return "Unable to complete this request. Check your details or sign in.";
      case 413:
      case 422:
        return "Check the submitted fields and try again.";
      case 429:
        return "Too many attempts. Wait one minute and try again.";
    }
  }
  return "Service unavailable. Check the connection and try again.";
}
