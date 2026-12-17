import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The audit service core accepts any user id: only audit-log.ts, which supplies the signed-in user, and the
  // audit tests may import it. The audit modules never use the legacy Basic Auth.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/audit-log.ts", "src/lib/audit-log*.test.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/audit-log-core", "@/lib/audit-log-core"],
          message: "Use auditedStoreOperation from @/lib/audit-log.",
        }],
      }],
    },
  },
  {
    files: ["src/lib/audit-log*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        paths: [{ name: "@/lib/admin-auth", message: "Audited operations use Better Auth roles only." }],
        patterns: [{
          group: ["**/admin-auth"],
          message: "Audited operations use Better Auth roles only.",
        }],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
