import { rootHosts } from "./platform";

type Env = Record<string, string | undefined>;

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
