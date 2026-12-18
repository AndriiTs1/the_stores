import "dotenv/config";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  CUSTOMER_AUTH_TEST,
  databaseOperationRefusal,
  INTEGRATION_PREVIEW,
  localDatabaseEnvironment,
} from "./database-environment-guard";

const commands: Record<string, string[]> = {
  migrate: ["migrate", "dev"],
  deploy: ["migrate", "deploy"],
  studio: ["studio"],
};

const command = process.argv[2];

if (
  !command ||
  !Object.hasOwn(commands, command) ||
  process.argv.length !== 3
) {
  console.error("DATABASE_COMMAND_FORBIDDEN");
  process.exit(1);
}

const target = localDatabaseEnvironment(process.env);

// The customer-auth test and integration preview databases only take reviewed migrations: no migrate dev (it may
// reset) and no studio.
if ((target === CUSTOMER_AUTH_TEST || target === INTEGRATION_PREVIEW) && command !== "deploy") {
  console.error("DATABASE_COMMAND_FORBIDDEN");
  process.exit(1);
}

const refusal = databaseOperationRefusal(
  process.env,
  target,
);

if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const result = spawnSync(
  resolve("node_modules/.bin/prisma"),
  commands[command],
  {
    stdio: "inherit",
    env: process.env,
    shell: false,
  },
);

if (result.error || result.status === null) {
  console.error("DATABASE_COMMAND_FAILED");
  process.exit(1);
}

process.exit(result.status);
