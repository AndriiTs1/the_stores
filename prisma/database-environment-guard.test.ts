import { describe, expect, it } from "vitest";
import {
  DATABASE_HOSTS,
  assertDatabaseOperation,
  classifyDatabase,
  databaseOperationRefusal,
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
