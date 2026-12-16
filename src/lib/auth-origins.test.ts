import { describe, expect, it } from "vitest";
import { resolveAuthOrigins, resolveAuthBaseURL } from "./auth-origins";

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
