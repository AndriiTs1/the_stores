import { parse } from "dotenv";
import {
  CUSTOMER_AUTH_TEST,
  DATABASE_TARGET_VARIABLE,
  databaseOperationRefusal,
} from "./database-environment-guard";

type Environment = Record<string, string | undefined>;

/** The only file the customer-auth test environment is read from (git-ignored, mode 600, owner-created). */
export const CUSTOMER_AUTH_ENV_FILE = ".env.customer-auth.local";

const FILE_VARIABLES = [DATABASE_TARGET_VARIABLE, "DATABASE_URL"] as const;

/**
 * Connection settings that could point a tool at another database. None may come from the shell: the file is
 * the single source. Files that tools load later (.env, .env.local) never override a variable that is already set.
 */
const CONNECTION_VARIABLES = [
  "DATABASE_URL",
  DATABASE_TARGET_VARIABLE,
  "DIRECT_URL",
  "SHADOW_DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL_NON_POOLING",
];

const CONNECTION_PREFIXES = ["PG", "NEON_"];

export type CustomerAuthEnvResult =
  | { ok: true; env: Environment }
  | { ok: false; code: string };

/**
 * Builds the environment for a command against the customer-auth test database, or refuses.
 * `contents` is the file's text (null when it is missing), `mode` its permission bits.
 */
export function prepareCustomerAuthEnv({
  contents,
  mode,
  processEnv,
}: {
  contents: string | null;
  mode: number;
  processEnv: Environment;
}): CustomerAuthEnvResult {
  if (contents === null) return { ok: false, code: "CUSTOMER_AUTH_ENV_FILE_MISSING" };
  if ((mode & 0o077) !== 0) return { ok: false, code: "CUSTOMER_AUTH_ENV_FILE_PERMISSIONS" };

  const parsed = parse(contents);
  const keys = Object.keys(parsed);

  if (keys.some((key) => !(FILE_VARIABLES as readonly string[]).includes(key))) {
    return { ok: false, code: "CUSTOMER_AUTH_ENV_FILE_UNEXPECTED_VARIABLE" };
  }
  if (FILE_VARIABLES.some((key) => !parsed[key])) {
    return { ok: false, code: "CUSTOMER_AUTH_ENV_FILE_VARIABLE_MISSING" };
  }
  if (parsed[DATABASE_TARGET_VARIABLE] !== CUSTOMER_AUTH_TEST) {
    return { ok: false, code: "DATABASE_TARGET_MARKER_REQUIRED" };
  }

  const conflict = Object.keys(processEnv).some(
    (key) =>
      processEnv[key] !== undefined &&
      (CONNECTION_VARIABLES.includes(key) || CONNECTION_PREFIXES.some((prefix) => key.startsWith(prefix))),
  );
  if (conflict) return { ok: false, code: "CONFLICTING_DATABASE_VARIABLE" };

  const env = {
    ...processEnv,
    [DATABASE_TARGET_VARIABLE]: CUSTOMER_AUTH_TEST,
    DATABASE_URL: parsed.DATABASE_URL,
  };
  const refusal = databaseOperationRefusal(env, CUSTOMER_AUTH_TEST);

  return refusal ? { ok: false, code: refusal } : { ok: true, env };
}
