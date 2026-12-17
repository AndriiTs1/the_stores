/**
 * Runs one command against the customer-auth test database (Neon project the-stores-customer-auth-test):
 *   npm run with-customer-auth-env -- <command> [args…]
 * The connection comes only from .env.customer-auth.local; the command starts with DATABASE_URL and the target
 * marker already set, so Next.js, Prisma, dotenv and Vitest never fall back to .env. Prints refusal codes only.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CUSTOMER_AUTH_ENV_FILE, prepareCustomerAuthEnv } from "../prisma/customer-auth-env";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const file = resolve(root, CUSTOMER_AUTH_ENV_FILE);

const args = process.argv.slice(2);
if (args[0] === "--") args.shift();
if (args.length === 0) {
  console.error("CUSTOMER_AUTH_COMMAND_REQUIRED");
  process.exit(1);
}

let contents: string | null = null;
let mode = 0;
try {
  mode = statSync(file).mode;
  contents = readFileSync(file, "utf8");
} catch {
  contents = null;
}

const prepared = prepareCustomerAuthEnv({ contents, mode, processEnv: process.env });
if (!prepared.ok) {
  console.error(prepared.code);
  process.exit(1);
}

const result = spawnSync(args[0], args.slice(1), {
  cwd: root,
  stdio: "inherit",
  env: prepared.env as NodeJS.ProcessEnv,
  shell: false,
});

if (result.error || result.status === null) {
  console.error("CUSTOMER_AUTH_COMMAND_FAILED");
  process.exit(1);
}

process.exit(result.status);
