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
  // Separate Neon project the-stores-customer-auth-test (damp-recipe-35263612): synthetic customer-auth data only.
  "customer-auth-test":
    "ep-plain-firefly-bh2d5gln.c-10.eu-central-1.aws.neon.tech",
  // Branch integration-preview of that project (2026-12-18): the Vercel Preview of integration/out-ui-01-auth only,
  // synthetic data only (its own password; the test branch is unchanged).
  "integration-preview":
    "ep-odd-lake-bhvpppzc.c-10.eu-central-1.aws.neon.tech",
} as const;

/**
 * The customer-auth test database is chosen explicitly, never by fallback: the marker must be set
 * (scripts/with-customer-auth-env.mts sets it together with that database's URL) and the host must match.
 */
export const DATABASE_TARGET_VARIABLE = "THE_STORES_DATABASE_TARGET";
export const CUSTOMER_AUTH_TEST = "customer-auth-test";
export const INTEGRATION_PREVIEW = "integration-preview";

/** Databases reached only with their own marker, by a direct connection with channel binding (no pooler). */
const MARKED_TARGETS: readonly string[] = [CUSTOMER_AUTH_TEST, INTEGRATION_PREVIEW];

export type GuardedDatabaseEnvironment =
  | "development"
  | "test"
  | typeof CUSTOMER_AUTH_TEST
  | typeof INTEGRATION_PREVIEW;

export type DatabaseEnvironment =
  | "development"
  | "test"
  | "preview"
  | "production"
  | typeof CUSTOMER_AUTH_TEST
  | typeof INTEGRATION_PREVIEW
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
  if (host === DATABASE_HOSTS[CUSTOMER_AUTH_TEST]) return CUSTOMER_AUTH_TEST;
  if (host === DATABASE_HOSTS[INTEGRATION_PREVIEW]) return INTEGRATION_PREVIEW;

  return "unknown";
}

/**
 * The database a local operation must target: the customer-auth test database or the integration preview database
 * with their marker, else development.
 */
export function localDatabaseEnvironment(
  env: Environment,
): "development" | typeof CUSTOMER_AUTH_TEST | typeof INTEGRATION_PREVIEW {
  const marker = env[DATABASE_TARGET_VARIABLE];
  return marker === CUSTOMER_AUTH_TEST || marker === INTEGRATION_PREVIEW ? marker : "development";
}

export function databaseOperationRefusal(
  env: Environment,
  expected: GuardedDatabaseEnvironment,
): string | null {
  if (env.VERCEL_ENV) {
    return "HOSTED_DATABASE_OPERATION_FORBIDDEN";
  }

  if (env.NODE_ENV === "production") {
    return "PRODUCTION_RUNTIME_FORBIDDEN";
  }

  return databaseTargetRefusal(env, expected);
}

/**
 * Whether DATABASE_URL and the marker point at exactly the expected guarded database (host, name, TLS, no
 * overrides). The runtime checks above are the caller's: databaseOperationRefusal for local operations, the local
 * production preview (src/lib/auth-origins.ts) for its own.
 */
export function databaseTargetRefusal(
  env: Environment,
  expected: GuardedDatabaseEnvironment,
): string | null {
  const marker = env[DATABASE_TARGET_VARIABLE];

  if (MARKED_TARGETS.includes(expected)) {
    if (marker !== expected) {
      return "DATABASE_TARGET_MARKER_REQUIRED";
    }
  } else if (marker) {
    // A customer-auth or integration-preview run never reaches the development or test databases.
    return "DATABASE_TARGET_MARKER_MISMATCH";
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

  if (MARKED_TARGETS.includes(expected)) {
    // Direct connection with channel binding only (no pgbouncer: session locks, AR-OUT-2.4-1).
    if (binding.length !== 1) return "DATABASE_CHANNEL_BINDING_INVALID";
    if (url.hostname.toLowerCase().includes("-pooler.")) return "DATABASE_POOLER_FORBIDDEN";
  }

  return null;
}

export function assertDatabaseOperation(
  env: Environment,
  expected: GuardedDatabaseEnvironment,
): void {
  const refusal = databaseOperationRefusal(env, expected);

  if (refusal) {
    throw new Error(refusal);
  }
}
