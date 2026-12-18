import { describe, expect, it } from "vitest";
import { DATABASE_HOSTS } from "./database-environment-guard";
import { GUARDED_ENV_FILES, prepareCustomerAuthEnv, prepareGuardedEnv } from "./customer-auth-env";

const AUTH_HOST = DATABASE_HOSTS["customer-auth-test"];
const authUrl = (host: string = AUTH_HOST) =>
  `postgresql://user:fake-secret@${host}/neondb?sslmode=verify-full&channel_binding=require`;
const file = (url = authUrl(), marker = "customer-auth-test") =>
  `THE_STORES_DATABASE_TARGET=${marker}\nDATABASE_URL=${url}\n`;
const run = (contents: string | null, processEnv: Record<string, string | undefined> = {}, mode = 0o100600) =>
  prepareCustomerAuthEnv({ contents, mode, processEnv });

describe("customer-auth environment wrapper", () => {
  it("builds the environment from the file only", () => {
    const result = run(file(), { PATH: "/usr/bin", NODE_ENV: "development" });
    expect(result).toEqual({
      ok: true,
      env: {
        PATH: "/usr/bin",
        NODE_ENV: "development",
        THE_STORES_DATABASE_TARGET: "customer-auth-test",
        DATABASE_URL: authUrl(),
      },
    });
  });

  it("refuses a missing file", () => {
    expect(run(null)).toEqual({ ok: false, code: "CUSTOMER_AUTH_ENV_FILE_MISSING" });
  });

  it.each([0o100644, 0o100640, 0o100604])("refuses a file readable by others (%o)", (mode) => {
    expect(run(file(), {}, mode)).toEqual({ ok: false, code: "CUSTOMER_AUTH_ENV_FILE_PERMISSIONS" });
  });

  it("refuses a wrong or missing marker", () => {
    expect(run(file(authUrl(), "development"))).toEqual({ ok: false, code: "DATABASE_TARGET_MARKER_REQUIRED" });
    expect(run(`DATABASE_URL=${authUrl()}\n`)).toEqual({ ok: false, code: "CUSTOMER_AUTH_ENV_FILE_VARIABLE_MISSING" });
  });

  it("refuses extra variables in the file", () => {
    expect(run(`${file()}DIRECT_URL=${authUrl()}\n`))
      .toEqual({ ok: false, code: "CUSTOMER_AUTH_ENV_FILE_UNEXPECTED_VARIABLE" });
  });

  it("refuses a substituted host: production, OUTLET DEV, TEST, Preview, unknown", () => {
    expect(run(file(authUrl(DATABASE_HOSTS.production)))).toEqual({ ok: false, code: "PRODUCTION_DATABASE_FORBIDDEN" });
    for (const host of [DATABASE_HOSTS.development, DATABASE_HOSTS.test, DATABASE_HOSTS.preview, "ep-x.example.com"]) {
      expect(run(file(authUrl(host))), host).toEqual({ ok: false, code: "DATABASE_ENVIRONMENT_MISMATCH" });
    }
  });

  it.each([
    "DATABASE_URL", "THE_STORES_DATABASE_TARGET", "DIRECT_URL", "SHADOW_DATABASE_URL", "POSTGRES_URL",
    "PGHOST", "PGPASSWORD", "PGDATABASE", "NEON_API_KEY",
  ])("refuses a conflicting %s from the shell", (key) => {
    expect(run(file(), { [key]: "x" })).toEqual({ ok: false, code: "CONFLICTING_DATABASE_VARIABLE" });
  });

  it("keeps the hosted and production-runtime refusals", () => {
    expect(run(file(), { VERCEL_ENV: "preview" })).toEqual({ ok: false, code: "HOSTED_DATABASE_OPERATION_FORBIDDEN" });
    expect(run(file(), { NODE_ENV: "production" })).toEqual({ ok: false, code: "PRODUCTION_RUNTIME_FORBIDDEN" });
  });
});

describe("wrapper for the integration preview database", () => {
  const PREVIEW_HOST = DATABASE_HOSTS["integration-preview"];
  const previewUrl = `postgresql://user:fake-secret@${PREVIEW_HOST}/neondb?sslmode=verify-full&channel_binding=require`;
  const previewFile = (url = previewUrl, marker = "integration-preview") =>
    `THE_STORES_DATABASE_TARGET=${marker}\nDATABASE_URL=${url}\n`;
  const runPreview = (contents: string | null, mode = 0o100600) =>
    prepareGuardedEnv({ contents, mode, processEnv: {}, target: "integration-preview" });

  it("has its own file", () => {
    expect(GUARDED_ENV_FILES["integration-preview"]).toBe(".env.integration-preview.local");
    expect(GUARDED_ENV_FILES["customer-auth-test"]).toBe(".env.customer-auth.local");
  });

  it("builds the environment for its own database only", () => {
    expect(runPreview(previewFile())).toEqual({
      ok: true,
      env: { THE_STORES_DATABASE_TARGET: "integration-preview", DATABASE_URL: previewUrl },
    });
    expect(runPreview(previewFile(authUrl()))).toEqual({ ok: false, code: "DATABASE_ENVIRONMENT_MISMATCH" });
    expect(runPreview(previewFile(previewUrl, "customer-auth-test")))
      .toEqual({ ok: false, code: "DATABASE_TARGET_MARKER_REQUIRED" });
    expect(runPreview(previewFile(), 0o100644)).toEqual({ ok: false, code: "CUSTOMER_AUTH_ENV_FILE_PERMISSIONS" });
  });

  it("the customer-auth wrapper never opens it", () => {
    expect(run(previewFile(previewUrl, "customer-auth-test"))).toEqual({ ok: false, code: "DATABASE_ENVIRONMENT_MISMATCH" });
  });
});
