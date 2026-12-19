import { rootHosts } from "./platform";
import {
  CUSTOMER_AUTH_TEST,
  DATABASE_TARGET_VARIABLE,
  databaseTargetRefusal,
} from "../../prisma/database-environment-guard";

type Env = Record<string, string | undefined>;

/**
 * Local production preview (Stage 3.8d): a production build served over HTTPS on this machine only
 * (scripts/customer-auth-preview-server.mts), against the customer-auth test database. Off unless every
 * condition holds; the exact origin is then trusted in addition to the normal rules, which stay unchanged.
 */
export const LOCAL_PREVIEW_FLAG = "THE_STORES_LOCAL_PRODUCTION_PREVIEW";
export const LOCAL_PREVIEW_ORIGIN = "https://localhost:3200";

export function localPreviewRefusal(env: Env = process.env): string | null {
  if (env[LOCAL_PREVIEW_FLAG] !== "1") return "LOCAL_PREVIEW_FLAG_REQUIRED";
  if (env.NODE_ENV !== "production") return "LOCAL_PREVIEW_PRODUCTION_BUILD_REQUIRED";
  if (env.VERCEL || env.VERCEL_ENV) return "LOCAL_PREVIEW_HOSTED_FORBIDDEN";
  if (env[DATABASE_TARGET_VARIABLE] !== CUSTOMER_AUTH_TEST) return "DATABASE_TARGET_MARKER_REQUIRED";
  return databaseTargetRefusal(env, CUSTOMER_AUTH_TEST);
}

export function resolveAuthOrigins(
  env: Env = process.env,
): string[] {
  const origins = new Set<string>();

  const localAllowed =
    env.VERCEL_ENV !== "preview" &&
    env.VERCEL_ENV !== "production" &&
    (env.NODE_ENV === "development" ||
      env.NODE_ENV === "test");

  const hosts = rootHosts(env);

  if (
    localAllowed &&
    (env.ROOT_DOMAIN ?? "localhost:3000")
      .toLowerCase() === "localhost:3000"
  ) {
    hosts.add("demo.localhost:3000");
  }

  if (localPreviewRefusal(env) === null) {
    origins.add(LOCAL_PREVIEW_ORIGIN);
  }

  for (const host of hosts) {
    if (
      host.length > 253 ||
      !/^[a-z0-9.-]+(?::[0-9]{1,5})?$/.test(host)
    ) continue;

    const hostname = host.split(":")[0];

    const local =
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname === "127.0.0.1";

    if (local && !localAllowed) continue;
    if (!local && host.includes(":")) continue;

    if (
      !hostname.split(".").every(
        label =>
          /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
            .test(label),
      )
    ) continue;

    try {
      const url = new URL(
        `${local ? "http" : "https"}://${host}`,
      );

      if (
        url.hostname !== hostname ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
      ) continue;

      origins.add(url.origin);
    } catch {
      continue;
    }
  }

  return [...origins];
}

/** Authentication must never infer its canonical URL from a request. */
export function resolveAuthBaseURL(
  env: Env = process.env,
): string {
  if (env.BETTER_AUTH_TRUSTED_ORIGINS) {
    throw new Error("UNMANAGED_AUTH_TRUSTED_ORIGINS");
  }

  const value = env.BETTER_AUTH_URL;

  if (!value || value !== value.trim()) {
    throw new Error("INVALID_AUTH_BASE_URL");
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("INVALID_AUTH_BASE_URL");
  }

  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (value !== url.origin &&
      value !== `${url.origin}/`) ||
    !resolveAuthOrigins(env).includes(url.origin)
  ) {
    throw new Error("INVALID_AUTH_BASE_URL");
  }

  return url.origin;
}
