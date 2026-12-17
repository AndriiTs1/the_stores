import { describe, expect, it } from "vitest";
import {
  LOCAL_PREVIEW_ORIGIN,
  localPreviewRefusal,
  resolveAuthOrigins,
  resolveAuthBaseURL,
} from "./auth-origins";

describe("Authentication trusted origins", () => {
  it("supports local development and the demo store", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "development",
      ROOT_DOMAIN: "localhost:3000",
    })).toEqual([
      "http://localhost:3000",
      "http://www.localhost:3000",
      "http://demo.localhost:3000",
    ]);
  });

  it("supports local tests", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "test",
    })).toContain("http://demo.localhost:3000");
  });

  it("rejects localhost in production", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "production",
    })).toEqual([]);
  });

  it("rejects localhost on Vercel Preview", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "development",
      VERCEL_ENV: "preview",
    })).toEqual([]);
  });

  it("supports configured production hosts", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      ROOT_DOMAIN: "Example.ch",
      VERCEL_URL: "stores-prod.vercel.app",
      VERCEL_BRANCH_URL: "stores-branch.vercel.app",
    })).toEqual([
      "https://example.ch",
      "https://www.example.ch",
      "https://stores-prod.vercel.app",
    ]);
  });

  it("supports the configured Preview deployment", () => {
    expect(resolveAuthOrigins({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "stores-preview.vercel.app",
      VERCEL_BRANCH_URL: "stores-branch.vercel.app",
    })).toEqual([
      "https://stores-branch.vercel.app",
      "https://stores-preview.vercel.app",
    ]);
  });

  it("does not trust arbitrary storefronts", () => {
    const origins = resolveAuthOrigins({
      NODE_ENV: "production",
      ROOT_DOMAIN: "example.ch",
    });

    expect(origins).not.toContain(
      "https://unknown.example.ch",
    );
    expect(origins).not.toContain(
      "https://foreign.vercel.app",
    );
    expect(origins).not.toContain(
      "https://shop.client.ch",
    );
    expect(origins.every(
      origin => !origin.includes("*"),
    )).toBe(true);
  });

  it.each([
    "*",
    "*.example.ch",
    "example.ch@foreign.ch",
    "example.ch/foreign",
    "example.ch?x=1",
    "example.ch#foreign",
    "example.ch,foreign.ch",
    "https://example.ch",
    "example.ch:8443",
    "example..ch",
    "-example.ch",
    "example-.ch",
    "2130706433",
    "0x7f000001",
    "127.0.0.1",
  ])("rejects unsafe production host %s", host => {
    expect(resolveAuthOrigins({
      NODE_ENV: "production",
      ROOT_DOMAIN: host,
    })).toEqual([]);
  });
});

describe("Canonical authentication base URL", () => {
  const dev = {
    NODE_ENV: "development",
    ROOT_DOMAIN: "localhost:3000",
  };

  const production = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    ROOT_DOMAIN: "example.ch",
  };

  it("accepts the configured local origin", () => {
    expect(resolveAuthBaseURL({
      ...dev,
      BETTER_AUTH_URL: "http://localhost:3000",
    })).toBe("http://localhost:3000");
  });

  it("normalizes a trailing slash", () => {
    expect(resolveAuthBaseURL({
      ...dev,
      BETTER_AUTH_URL: "http://localhost:3000/",
    })).toBe("http://localhost:3000");
  });

  it("accepts the configured production origin", () => {
    expect(resolveAuthBaseURL({
      ...production,
      BETTER_AUTH_URL: "https://example.ch",
    })).toBe("https://example.ch");
  });

  it("accepts an exact preview deployment origin", () => {
    expect(resolveAuthBaseURL({
      NODE_ENV: "production",
      VERCEL_ENV: "preview",
      VERCEL_URL: "stores-preview.vercel.app",
      BETTER_AUTH_URL: "https://stores-preview.vercel.app",
    })).toBe("https://stores-preview.vercel.app");
  });

  it.each([
    undefined,
    "",
    "https://foreign.example",
    "https://foreign.vercel.app",
    "http://example.ch",
    "http://localhost:3000",
    "https://example.ch.foreign.example",
    "https://example.ch@foreign.example",
    "https://user:password@example.ch",
    "https://example.ch/api/auth",
    "https://example.ch?x=1",
    "https://example.ch#fragment",
    " https://example.ch",
    "https://example.ch:8443",
    "javascript:alert(1)",
  ])("rejects invalid base URL %s", value => {
    expect(() => resolveAuthBaseURL({
      ...production,
      BETTER_AUTH_URL: value,
    })).toThrow("INVALID_AUTH_BASE_URL");
  });

  it("rejects implicit fallback to BASE_URL", () => {
    expect(() => resolveAuthBaseURL({
      ...production,
      BASE_URL: "https://example.ch",
    })).toThrow("INVALID_AUTH_BASE_URL");
  });
});

describe("Unmanaged authentication origin configuration", () => {
  const env = {
    NODE_ENV: "production",
    VERCEL_ENV: "production",
    ROOT_DOMAIN: "example.ch",
    BETTER_AUTH_URL: "https://example.ch",
  };

  it.each([
    "*",
    "https://foreign.example",
    "https://*.vercel.app",
    "https://example.ch,https://foreign.example",
    "https://example.ch",
    " ",
  ])("rejects additional origin configuration %s", value => {
    expect(() => resolveAuthBaseURL({
      ...env,
      BETTER_AUTH_TRUSTED_ORIGINS: value,
    })).toThrow("UNMANAGED_AUTH_TRUSTED_ORIGINS");
  });

  it("accepts an empty additional origin configuration", () => {
    expect(resolveAuthBaseURL({
      ...env,
      BETTER_AUTH_TRUSTED_ORIGINS: "",
    })).toBe("https://example.ch");
  });

  it("accepts an absent additional origin configuration", () => {
    expect(resolveAuthBaseURL(env)).toBe("https://example.ch");
  });
});

describe("Local production preview (https://localhost:3200)", () => {
  const AUTH_DB =
    "postgresql://user:secret@ep-plain-firefly-bh2d5gln.c-10.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require";
  const preview = {
    NODE_ENV: "production",
    THE_STORES_LOCAL_PRODUCTION_PREVIEW: "1",
    THE_STORES_DATABASE_TARGET: "customer-auth-test",
    DATABASE_URL: AUTH_DB,
    ROOT_DOMAIN: "localhost:3200",
    BETTER_AUTH_URL: "https://localhost:3200",
  };

  it("trusts exactly https://localhost:3200 when every condition holds", () => {
    expect(localPreviewRefusal(preview)).toBeNull();
    expect(resolveAuthOrigins(preview)).toEqual([LOCAL_PREVIEW_ORIGIN]);
    expect(resolveAuthBaseURL(preview)).toBe("https://localhost:3200");
  });

  it("is off by default", () => {
    expect(localPreviewRefusal({})).toBe("LOCAL_PREVIEW_FLAG_REQUIRED");
  });

  const AUTH_HOST = "ep-plain-firefly-bh2d5gln.c-10.eu-central-1.aws.neon.tech";
  it.each([
    ["no flag", { THE_STORES_LOCAL_PRODUCTION_PREVIEW: undefined }, "LOCAL_PREVIEW_FLAG_REQUIRED"],
    ["flag true", { THE_STORES_LOCAL_PRODUCTION_PREVIEW: "true" }, "LOCAL_PREVIEW_FLAG_REQUIRED"],
    ["flag 0", { THE_STORES_LOCAL_PRODUCTION_PREVIEW: "0" }, "LOCAL_PREVIEW_FLAG_REQUIRED"],
    ["flag with spaces", { THE_STORES_LOCAL_PRODUCTION_PREVIEW: " 1" }, "LOCAL_PREVIEW_FLAG_REQUIRED"],
    ["NODE_ENV development", { NODE_ENV: "development" }, "LOCAL_PREVIEW_PRODUCTION_BUILD_REQUIRED"],
    ["NODE_ENV test", { NODE_ENV: "test" }, "LOCAL_PREVIEW_PRODUCTION_BUILD_REQUIRED"],
    ["NODE_ENV missing", { NODE_ENV: undefined }, "LOCAL_PREVIEW_PRODUCTION_BUILD_REQUIRED"],
    ["VERCEL", { VERCEL: "1" }, "LOCAL_PREVIEW_HOSTED_FORBIDDEN"],
    ["VERCEL_ENV production (real Production)", { VERCEL_ENV: "production" }, "LOCAL_PREVIEW_HOSTED_FORBIDDEN"],
    ["VERCEL_ENV preview", { VERCEL_ENV: "preview" }, "LOCAL_PREVIEW_HOSTED_FORBIDDEN"],
    ["no database marker", { THE_STORES_DATABASE_TARGET: undefined }, "DATABASE_TARGET_MARKER_REQUIRED"],
    ["wrong database marker", { THE_STORES_DATABASE_TARGET: "development" }, "DATABASE_TARGET_MARKER_REQUIRED"],
    ["no DATABASE_URL", { DATABASE_URL: undefined }, "DATABASE_URL_REQUIRED"],
    ["Production database", { DATABASE_URL: AUTH_DB.replace(AUTH_HOST, "ep-dark-wave-b91zh7l8.c-7.eu-central-1.aws.neon.tech") }, "PRODUCTION_DATABASE_FORBIDDEN"],
    ["OUTLET DEV database", { DATABASE_URL: AUTH_DB.replace(AUTH_HOST, "ep-wild-smoke-b9jjmoxm.c-7.eu-central-1.aws.neon.tech") }, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["TEST database", { DATABASE_URL: AUTH_DB.replace(AUTH_HOST, "ep-silent-salad-b928emc6.c-7.eu-central-1.aws.neon.tech") }, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["Preview database", { DATABASE_URL: AUTH_DB.replace(AUTH_HOST, "ep-sparkling-base-b9p17gkx.c-7.eu-central-1.aws.neon.tech") }, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["unknown database host", { DATABASE_URL: AUTH_DB.replace(AUTH_HOST, "db.example.com") }, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["pooled connection", { DATABASE_URL: AUTH_DB.replace("bh2d5gln.", "bh2d5gln-pooler.") }, "DATABASE_POOLER_FORBIDDEN"],
    ["weaker TLS", { DATABASE_URL: AUTH_DB.replace("verify-full", "require") }, "DATABASE_TLS_REQUIRED"],
    ["another database name", { DATABASE_URL: AUTH_DB.replace("/neondb", "/other") }, "DATABASE_NAME_MISMATCH"],
  ] as const)("refuses: %s", (_, change, code) => {
    const env = { ...preview, ...change };
    expect(localPreviewRefusal(env)).toBe(code);
    expect(resolveAuthOrigins(env)).not.toContain(LOCAL_PREVIEW_ORIGIN);
    expect(() => resolveAuthBaseURL(env)).toThrow();
  });

  it.each([
    "http://localhost:3200",
    "https://localhost:3201",
    "https://localhost",
    "https://127.0.0.1:3200",
    "https://[::1]:3200",
    "https://LOCALHOST:3200",
    "https://localhost:3200.evil.example",
    "https://evil.example",
    "https://localhost:3200/api/auth",
    "https://user@localhost:3200",
  ])("refuses another base URL: %s", (url) => {
    expect(() => resolveAuthBaseURL({ ...preview, BETTER_AUTH_URL: url })).toThrow("INVALID_AUTH_BASE_URL");
  });

  it("trusts no other origin: neither http, another port or host, nor the request's Host or forwarded headers", () => {
    const origins = resolveAuthOrigins({ ...preview, HOST: "evil.example", X_FORWARDED_HOST: "evil.example" });
    expect(origins).toEqual(["https://localhost:3200"]);
    for (const other of ["http://localhost:3200", "https://localhost:3201", "https://127.0.0.1:3200", "https://evil.example"]) {
      expect(origins).not.toContain(other);
    }
  });

  it("leaves the real Production rules unchanged, even with the flag set there", () => {
    const real = { NODE_ENV: "production", VERCEL_ENV: "production", ROOT_DOMAIN: "example.ch", VERCEL_URL: "stores-prod.vercel.app" };
    const expected = ["https://example.ch", "https://www.example.ch", "https://stores-prod.vercel.app"];
    expect(resolveAuthOrigins(real)).toEqual(expected);
    expect(resolveAuthOrigins({ ...real, ...preview, VERCEL_ENV: "production", ROOT_DOMAIN: "example.ch" })).toEqual(expected);
    expect(() =>
      resolveAuthBaseURL({ ...real, ...preview, VERCEL_ENV: "production", ROOT_DOMAIN: "example.ch" }),
    ).toThrow("INVALID_AUTH_BASE_URL");
  });

  it("leaves local development unchanged", () => {
    const dev = { NODE_ENV: "development", ROOT_DOMAIN: "localhost:3000" };
    expect(resolveAuthOrigins({ ...dev, THE_STORES_LOCAL_PRODUCTION_PREVIEW: "1" })).toEqual(resolveAuthOrigins(dev));
  });
});
