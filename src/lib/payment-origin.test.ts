import { describe, expect, it, vi } from "vitest";
import { resolvePaymentOrigin } from "./payment-origin";

const env = {
  ROOT_DOMAIN: "example.ch",
  NODE_ENV: "production",
  VERCEL_ENV: "production",
};

function resolve(
  host: string | null,
  base = "/s/demo",
  overrides: Partial<
    Parameters<typeof resolvePaymentOrigin>[0]
  > = {},
) {
  return resolvePaymentOrigin({
    host,
    base,
    storeId: "store-1",
    storeSlug: "demo",
    ownsDomain: async () => false,
    env,
    ...overrides,
  });
}

describe("Trusted payment origins", () => {
  it("accepts the platform domain", async () => {
    await expect(resolve("example.ch"))
      .resolves.toBe("https://example.ch");
  });

  it("accepts the www platform domain", async () => {
    await expect(resolve("www.example.ch"))
      .resolves.toBe("https://www.example.ch");
  });

  it("normalizes host case", async () => {
    await expect(resolve("EXAMPLE.CH"))
      .resolves.toBe("https://example.ch");
  });

  it("accepts the current store subdomain", async () => {
    await expect(resolve("demo.example.ch", ""))
      .resolves.toBe("https://demo.example.ch");
  });

  it("rejects another store subdomain", async () => {
    await expect(resolve("other.example.ch", ""))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("checks custom domain ownership", async () => {
    const ownsDomain = vi.fn(async () => true);

    await expect(resolve("shop.client.ch", "", {
      ownsDomain,
    })).resolves.toBe("https://shop.client.ch");

    expect(ownsDomain).toHaveBeenCalledExactlyOnceWith(
      "shop.client.ch", "store-1",
    );
  });

  it("rejects an unregistered custom domain", async () => {
    await expect(resolve("foreign.example", ""))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("rejects a mismatched store path", async () => {
    await expect(resolve("example.ch", "/s/other"))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("rejects an external path prefix", async () => {
    await expect(resolve("example.ch", "//foreign.example"))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("rejects a path prefix on a custom domain", async () => {
    await expect(resolve("shop.client.ch", "/s/demo", {
      ownsDomain: async () => true,
    })).rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it.each([
    null,
    "",
    "example.ch@foreign.example",
    "example.ch/foreign",
    "example.ch?redirect=foreign",
    "example.ch#foreign",
    "example.ch,foreign.example",
    "https://example.ch",
    "example.ch:8443",
    "example.ch.foreign.example",
  ])("rejects an unsafe host %s", async host => {
    await expect(resolve(host))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("accepts local development", async () => {
    await expect(resolve("localhost:3000", "/s/demo", {
      env: {
        ROOT_DOMAIN: "localhost:3000",
        NODE_ENV: "development",
      },
    })).resolves.toBe("http://localhost:3000");
  });

  it("accepts a local store subdomain", async () => {
    await expect(resolve("demo.localhost:3000", "", {
      env: {
        ROOT_DOMAIN: "localhost:3000",
        NODE_ENV: "development",
      },
    })).resolves.toBe("http://demo.localhost:3000");
  });

  it("rejects localhost in production", async () => {
    await expect(resolve("localhost:3000", "/s/demo", {
      env: {
        ROOT_DOMAIN: "localhost:3000",
        NODE_ENV: "production",
      },
    })).rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });

  it("accepts the Vercel deployment domain", async () => {
    await expect(resolve("stores-abc.vercel.app", "/s/demo", {
      env: {
        ...env,
        VERCEL_URL: "stores-abc.vercel.app",
      },
    })).resolves.toBe("https://stores-abc.vercel.app");
  });

  it("accepts the configured preview branch domain", async () => {
    await expect(resolve("stores-preview.vercel.app", "/s/demo", {
      env: {
        ...env,
        VERCEL_ENV: "preview",
        VERCEL_BRANCH_URL: "stores-preview.vercel.app",
      },
    })).resolves.toBe("https://stores-preview.vercel.app");
  });

  it("rejects an unrelated Vercel deployment", async () => {
    await expect(resolve("foreign.vercel.app"))
      .rejects.toThrow("UNTRUSTED_PAYMENT_ORIGIN");
  });
});
