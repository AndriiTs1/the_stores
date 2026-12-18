import { describe, expect, it } from "vitest";
import { resolveLoginReturn } from "./login-return";

describe("resolveLoginReturn", () => {
  it.each(["de", "fr", "it", "en"])(
    "preserves the account path for %s",
    locale => {
      const path = `/s/demo/${locale}/account`;
      expect(resolveLoginReturn(path)).toBe(path);
    },
  );

  it.each(["de", "fr", "it", "en"])(
    "preserves the platform account path for %s",
    locale => {
      const path = `/${locale}/account`;
      expect(resolveLoginReturn(path)).toBe(path);
    },
  );

  it("preserves another valid store slug", () => {
    const path = "/s/example-store/en/account";
    expect(resolveLoginReturn(path)).toBe(path);
  });

  it.each([
    undefined,
    null,
    "",
    123,
    [],
    {},
    "/platform",
    "/admin",
    "/api/auth",
    "/s/demo/en/checkout",
    "/s/demo/ru/account",
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "javascript:alert(1)",
    "/s/demo/en/account?next=https://example.com",
    "/s/demo/en/account#fragment",
    "/s/demo/en/account\n",
    "/s/demo/../en/account",
    "/s/demo/en/account/../../admin",
    "/s/%2Fexample.com/en/account",
    "/s/demo/en/account%0a",
    "/s/demo/en/account/",
    " /s/demo/en/account",
    `/s/${"a".repeat(600)}/en/account`,
    "/ru/account",
    "/en/account/",
    "/en/account?next=//example.com",
    "//en/account",
    "/x/en/account",
    "/en/admin/account",
  ])("rejects unsupported return target: %j", value => {
    expect(resolveLoginReturn(value)).toBe("/platform");
  });
});
