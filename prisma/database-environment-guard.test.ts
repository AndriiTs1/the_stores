import { describe, expect, it } from "vitest";
import {
  DATABASE_HOSTS,
  assertDatabaseOperation,
  classifyDatabase,
  databaseOperationRefusal,
  localDatabaseEnvironment,
  normalizeDatabaseHost,
} from "./database-environment-guard";

const TEST_HOST = DATABASE_HOSTS.test;

const url = (host: string) =>
  `postgresql://user:fake-secret@${host}/neondb?sslmode=verify-full`;

const dev = url(DATABASE_HOSTS.development);
const test = url(TEST_HOST);

describe("database environment classification", () => {
  it("normalizes direct and pooled hosts", () => {
    expect(
      normalizeDatabaseHost(
        DATABASE_HOSTS.production.replace(".c-", "-pooler.c-"),
      ),
    ).toBe(DATABASE_HOSTS.production);
  });

  it.each([
    ["development", DATABASE_HOSTS.development],
    ["test", DATABASE_HOSTS.test],
    ["preview", DATABASE_HOSTS.preview],
    ["production", DATABASE_HOSTS.production],
  ] as const)("recognizes %s", (expected, host) => {
    expect(classifyDatabase(url(host))).toBe(expected);
    expect(
      classifyDatabase(url(host.replace(".c-", "-pooler.c-"))),
    ).toBe(expected);
  });

  it("recognizes the approved test host", () => {
    expect(classifyDatabase(test)).toBe("test");
  });

  it("rejects unknown hosts", () => {
    expect(classifyDatabase(url("ep-unknown.example.com"))).toBe("unknown");
    expect(classifyDatabase(url("localhost"))).toBe("unknown");
  });

  it("rejects malformed and unsupported URLs", () => {
    expect(classifyDatabase(undefined)).toBe("unknown");
    expect(classifyDatabase("invalid")).toBe("unknown");
    expect(classifyDatabase("https://example.com")).toBe("unknown");
  });

  it("does not reclassify known environments as test", () => {
    for (const [expected, host] of Object.entries(DATABASE_HOSTS)) {
      expect(classifyDatabase(url(host))).toBe(expected);
    }
  });
});

describe("database operation safety", () => {
  it("allows verified development configuration", () => {
    expect(databaseOperationRefusal(
      { DATABASE_URL: dev }, "development",
    )).toBeNull();
  });

  it("allows the approved test environment", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: test,
      APPROVED_TEST_DB_HOST: TEST_HOST,
    }, "test")).toBeNull();
  });

  it.each(["development", "test"] as const)(
    "blocks production for %s",
    expected => {
      expect(databaseOperationRefusal({
        DATABASE_URL: url(DATABASE_HOSTS.production),
        APPROVED_TEST_DB_HOST: DATABASE_HOSTS.production,
      }, expected)).toBe("PRODUCTION_DATABASE_FORBIDDEN");
    },
  );

  it("blocks preview", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: url(DATABASE_HOSTS.preview),
    }, "development")).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it("does not permit development as test", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev,
      APPROVED_TEST_DB_HOST: DATABASE_HOSTS.development,
    }, "test")).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it("does not permit test as development", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: test,
      APPROVED_TEST_DB_HOST: TEST_HOST,
    }, "development")).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it("blocks an unapproved test host", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: url("ep-unknown.example.com"),
      APPROVED_TEST_DB_HOST: "ep-unknown.example.com",
    }, "test")).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it.each(["production", "preview", "development"])(
    "blocks hosted operations: %s",
    VERCEL_ENV => {
      expect(databaseOperationRefusal({
        DATABASE_URL: dev, VERCEL_ENV,
      }, "development")).toBe("HOSTED_DATABASE_OPERATION_FORBIDDEN");
    },
  );

  it("blocks production runtime", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev,
      NODE_ENV: "production",
    }, "development")).toBe("PRODUCTION_RUNTIME_FORBIDDEN");
  });

  it("requires DATABASE_URL", () => {
    expect(databaseOperationRefusal(
      {}, "development",
    )).toBe("DATABASE_URL_REQUIRED");
  });

  it("rejects another database name", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev.replace("/neondb", "/other"),
    }, "development")).toBe("DATABASE_NAME_MISMATCH");
  });

  it.each([
    "require",
    "disable",
    "prefer",
    "verify-ca",
    "",
  ])("rejects insufficient TLS: %s", mode => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev.replace("verify-full", mode),
    }, "development")).toBe("DATABASE_TLS_REQUIRED");
  });

  it("rejects duplicate SSL parameters", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev + "&sslmode=disable",
    }, "development")).toBe("DATABASE_TLS_REQUIRED");
  });

  it.each(["host", "hostaddr", "service", "port", "dbname"])(
    "rejects connection target override: %s",
    key => {
      expect(databaseOperationRefusal({
        DATABASE_URL: dev + `&${key}=override`,
      }, "development")).toBe(
        "DATABASE_TARGET_OVERRIDE_FORBIDDEN",
      );
    },
  );

  it("throws without leaking credentials", () => {
    expect(() => assertDatabaseOperation({
      DATABASE_URL: url(DATABASE_HOSTS.production),
    }, "development")).toThrow(
      /^PRODUCTION_DATABASE_FORBIDDEN$/,
    );
  });
});

describe("strict database connection parameters", () => {
  it("rejects nonstandard ports", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev.replace("/neondb", ":6432/neondb"),
    }, "development")).toBe("DATABASE_PORT_FORBIDDEN");
  });

  it("rejects URL fragments", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev + "#fragment",
    }, "development")).toBe("DATABASE_FRAGMENT_FORBIDDEN");
  });

  it.each(["ssl", "options", "HOST", "sslcert", "sslrootcert"])(
    "rejects unapproved parameter: %s",
    key => {
      expect(databaseOperationRefusal({
        DATABASE_URL: dev + `&${key}=override`,
      }, "development")).toBe(
        "DATABASE_TARGET_OVERRIDE_FORBIDDEN",
      );
    },
  );

  it("allows required channel binding", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev + "&channel_binding=require",
    }, "development")).toBeNull();
  });

  it("rejects disabled channel binding", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL: dev + "&channel_binding=disable",
    }, "development")).toBe(
      "DATABASE_CHANNEL_BINDING_INVALID",
    );
  });

  it("rejects duplicate channel binding", () => {
    expect(databaseOperationRefusal({
      DATABASE_URL:
        dev + "&channel_binding=require&channel_binding=require",
    }, "development")).toBe(
      "DATABASE_CHANNEL_BINDING_INVALID",
    );
  });
});

describe("customer-auth test database", () => {
  const AUTH_HOST = DATABASE_HOSTS["customer-auth-test"];
  const authUrl = (host: string = AUTH_HOST) =>
    `postgresql://user:fake-secret@${host}/neondb?sslmode=verify-full&channel_binding=require`;
  const marker = { THE_STORES_DATABASE_TARGET: "customer-auth-test" };

  it("is classified as its own environment", () => {
    expect(classifyDatabase(authUrl())).toBe("customer-auth-test");
  });

  it("allows the approved host with the marker", () => {
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: authUrl() }, "customer-auth-test")).toBeNull();
  });

  it("requires the marker", () => {
    expect(databaseOperationRefusal({ DATABASE_URL: authUrl() }, "customer-auth-test"))
      .toBe("DATABASE_TARGET_MARKER_REQUIRED");
    expect(databaseOperationRefusal(
      { THE_STORES_DATABASE_TARGET: "development", DATABASE_URL: authUrl() }, "customer-auth-test",
    )).toBe("DATABASE_TARGET_MARKER_REQUIRED");
  });

  it("refuses production explicitly", () => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: authUrl(DATABASE_HOSTS.production) }, "customer-auth-test",
    )).toBe("PRODUCTION_DATABASE_FORBIDDEN");
  });

  it.each(["development", "test", "preview"] as const)("refuses the %s database", (name) => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: authUrl(DATABASE_HOSTS[name]) }, "customer-auth-test",
    )).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it("refuses an unknown endpoint", () => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: authUrl("ep-plain-firefly-bh2d5gln.c-10.eu-central-1.aws.neon.tech.evil.com") },
      "customer-auth-test",
    )).toBe("DATABASE_ENVIRONMENT_MISMATCH");
  });

  it("refuses the pooled endpoint and missing channel binding", () => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: authUrl(AUTH_HOST.replace(".c-10.", "-pooler.c-10.")) }, "customer-auth-test",
    )).toBe("DATABASE_POOLER_FORBIDDEN");
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: `postgresql://u:p@${AUTH_HOST}/neondb?sslmode=verify-full` }, "customer-auth-test",
    )).toBe("DATABASE_CHANNEL_BINDING_INVALID");
  });

  it("keeps the shared checks: TLS, database name, hosted and production runtime", () => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: `postgresql://u:p@${AUTH_HOST}/neondb?sslmode=require&channel_binding=require` },
      "customer-auth-test",
    )).toBe("DATABASE_TLS_REQUIRED");
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: authUrl().replace("/neondb", "/other") }, "customer-auth-test",
    )).toBe("DATABASE_NAME_MISMATCH");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: authUrl(), VERCEL_ENV: "preview" }, "customer-auth-test"))
      .toBe("HOSTED_DATABASE_OPERATION_FORBIDDEN");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: authUrl(), NODE_ENV: "production" }, "customer-auth-test"))
      .toBe("PRODUCTION_RUNTIME_FORBIDDEN");
  });

  it("is never reachable as development or test, and the marker blocks those", () => {
    expect(databaseOperationRefusal({ DATABASE_URL: authUrl() }, "development")).toBe("DATABASE_ENVIRONMENT_MISMATCH");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: dev }, "development"))
      .toBe("DATABASE_TARGET_MARKER_MISMATCH");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: test }, "test"))
      .toBe("DATABASE_TARGET_MARKER_MISMATCH");
  });

  it("selects the local target only by the marker", () => {
    expect(localDatabaseEnvironment({})).toBe("development");
    expect(localDatabaseEnvironment({ THE_STORES_DATABASE_TARGET: "other" })).toBe("development");
    expect(localDatabaseEnvironment(marker)).toBe("customer-auth-test");
  });
});

describe("integration preview database (branch integration-preview)", () => {
  const PREVIEW_HOST = DATABASE_HOSTS["integration-preview"];
  const url = (host: string = PREVIEW_HOST) =>
    `postgresql://user:fake-secret@${host}/neondb?sslmode=verify-full&channel_binding=require`;
  const marker = { THE_STORES_DATABASE_TARGET: "integration-preview" };

  it("is its own database, distinct from every other one", () => {
    expect(classifyDatabase(url())).toBe("integration-preview");
    const others = Object.entries(DATABASE_HOSTS).filter(([name]) => name !== "integration-preview");
    for (const [, host] of others) expect(host).not.toBe(PREVIEW_HOST);
  });

  it("only with its own marker and host", () => {
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url() }, "integration-preview")).toBeNull();
    expect(databaseOperationRefusal({ DATABASE_URL: url() }, "integration-preview"))
      .toBe("DATABASE_TARGET_MARKER_REQUIRED");
    expect(databaseOperationRefusal(
      { THE_STORES_DATABASE_TARGET: "customer-auth-test", DATABASE_URL: url() }, "integration-preview",
    )).toBe("DATABASE_TARGET_MARKER_REQUIRED");
  });

  it("its marker never reaches another database, and the customer-auth marker never reaches it", () => {
    for (const name of ["production", "preview", "development", "test", "customer-auth-test"] as const) {
      expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url(DATABASE_HOSTS[name]) }, "integration-preview"))
        .not.toBeNull();
    }
    expect(databaseOperationRefusal(
      { THE_STORES_DATABASE_TARGET: "customer-auth-test", DATABASE_URL: url() }, "customer-auth-test",
    )).toBe("DATABASE_ENVIRONMENT_MISMATCH");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url() }, "development"))
      .toBe("DATABASE_TARGET_MARKER_MISMATCH");
  });

  it("a direct connection with channel binding only; never hosted or in production", () => {
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: url(PREVIEW_HOST.replace(/^(ep-[^.]+)\./, "$1-pooler.")) }, "integration-preview",
    )).toBe("DATABASE_POOLER_FORBIDDEN");
    expect(databaseOperationRefusal(
      { ...marker, DATABASE_URL: `postgresql://u:p@${PREVIEW_HOST}/neondb?sslmode=verify-full` }, "integration-preview",
    )).toBe("DATABASE_CHANNEL_BINDING_INVALID");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url().replace("verify-full", "require") }, "integration-preview"))
      .toBe("DATABASE_TLS_REQUIRED");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url(), VERCEL_ENV: "preview" }, "integration-preview"))
      .toBe("HOSTED_DATABASE_OPERATION_FORBIDDEN");
    expect(databaseOperationRefusal({ ...marker, DATABASE_URL: url(), NODE_ENV: "production" }, "integration-preview"))
      .toBe("PRODUCTION_RUNTIME_FORBIDDEN");
  });

  it("local operations choose it only by its marker", () => {
    expect(localDatabaseEnvironment(marker)).toBe("integration-preview");
  });
});
