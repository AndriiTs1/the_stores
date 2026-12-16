/**
 * Safety policy for local database development operations.
 * This is not a replacement for database access controls.
 * Production application runtime is intentionally unaffected.
 */

export const DATABASE_HOSTS = {
  development:
    "ep-wild-smoke-b9jjmoxm.c-7.eu-central-1.aws.neon.tech",
  test:
    "ep-silent-salad-b928emc6.c-7.eu-central-1.aws.neon.tech",
  preview:
    "ep-sparkling-base-b9p17gkx.c-7.eu-central-1.aws.neon.tech",
  production:
    "ep-dark-wave-b91zh7l8.c-7.eu-central-1.aws.neon.tech",
} as const;

export type DatabaseEnvironment =
  | "development"
  | "test"
  | "preview"
  | "production"
  | "unknown";

type Environment = Record<string, string | undefined>;

export function normalizeDatabaseHost(host: string): string {
  return host.trim().toLowerCase().replace("-pooler.", ".");
}

export function classifyDatabase(
  raw: string | undefined,
): DatabaseEnvironment {
  if (!raw) return "unknown";

  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    return "unknown";
  }

  if (
    url.protocol !== "postgresql:" &&
    url.protocol !== "postgres:"
  ) {
    return "unknown";
  }

  const host = normalizeDatabaseHost(url.hostname);

  if (host === DATABASE_HOSTS.production) return "production";
  if (host === DATABASE_HOSTS.preview) return "preview";
  if (host === DATABASE_HOSTS.development) return "development";

  if (host === DATABASE_HOSTS.test) return "test";

  return "unknown";
}

export function databaseOperationRefusal(
  env: Environment,
  expected: "development" | "test",
): string | null {
  if (env.VERCEL_ENV) {
    return "HOSTED_DATABASE_OPERATION_FORBIDDEN";
  }

  if (env.NODE_ENV === "production") {
    return "PRODUCTION_RUNTIME_FORBIDDEN";
  }

  const raw = env.DATABASE_URL;

  if (!raw) return "DATABASE_URL_REQUIRED";

  const actual = classifyDatabase(raw);

  if (actual === "production") {
    return "PRODUCTION_DATABASE_FORBIDDEN";
  }

  if (actual !== expected) {
    return "DATABASE_ENVIRONMENT_MISMATCH";
  }

  const url = new URL(raw);

  if (url.pathname !== "/neondb") {
    return "DATABASE_NAME_MISMATCH";
  }

  if (url.port && url.port !== "5432") {
    return "DATABASE_PORT_FORBIDDEN";
  }

  if (url.hash) {
    return "DATABASE_FRAGMENT_FORBIDDEN";
  }

  const sslModes = url.searchParams.getAll("sslmode");

  if (
    sslModes.length !== 1 ||
    sslModes[0] !== "verify-full"
  ) {
    return "DATABASE_TLS_REQUIRED";
  }

  for (const key of url.searchParams.keys()) {
    if (key !== "sslmode" && key !== "channel_binding") {
      return "DATABASE_TARGET_OVERRIDE_FORBIDDEN";
    }
  }

  const binding = url.searchParams.getAll("channel_binding");

  if (
    binding.length > 1 ||
    (binding.length === 1 && binding[0] !== "require")
  ) {
    return "DATABASE_CHANNEL_BINDING_INVALID";
  }

  return null;
}

export function assertDatabaseOperation(
  env: Environment,
  expected: "development" | "test",
): void {
  const refusal = databaseOperationRefusal(env, expected);

  if (refusal) {
    throw new Error(refusal);
  }
}
