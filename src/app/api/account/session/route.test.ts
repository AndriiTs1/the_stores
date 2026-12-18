import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountPanelState } from "@/lib/account-panel-state";

const mocks = vi.hoisted(() => ({
  state: vi.fn<() => Promise<AccountPanelState>>(),
  belongs: vi.fn<(binding: unknown) => Promise<boolean>>(),
}));
// One read without refresh (checkAccountView), modelled here as the state plus the binding's match.
vi.mock("@/lib/account-panel-state", () => ({
  checkAccountView: async (binding: unknown) => {
    const state = await mocks.state();
    return { state, match: state === "LOAD_FAILED" ? false : await mocks.belongs(binding) };
  },
}));

import { dynamic, GET } from "./route";

const request = (binding?: string) =>
  new Request("http://localhost/api/account/session", { headers: binding ? { "x-account-view": binding } : {} });

beforeEach(() => {
  mocks.state.mockReset();
  mocks.belongs.mockReset();
});

describe("GET /api/account/session", () => {
  it.each(["GUEST", "AUTHORIZED", "EMAIL_NOT_VERIFIED"] as const)(
    "%s: 200 with the state name and the match only",
    async (state) => {
      mocks.state.mockResolvedValue(state);
      mocks.belongs.mockResolvedValue(state !== "GUEST");
      const response = await GET(request("salt.mac"));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ state, match: state !== "GUEST" });
      expect(mocks.belongs).toHaveBeenCalledWith("salt.mac");
    },
  );

  it("another customer's session: match false", async () => {
    mocks.state.mockResolvedValue("AUTHORIZED");
    mocks.belongs.mockResolvedValue(false);
    expect(await (await GET(request("salt.mac"))).json()).toEqual({ state: "AUTHORIZED", match: false });
  });

  it("without a binding header the server is asked with null", async () => {
    mocks.state.mockResolvedValue("AUTHORIZED");
    mocks.belongs.mockResolvedValue(false);
    await GET(request());
    expect(mocks.belongs).toHaveBeenCalledWith(null);
  });

  it("LOAD_FAILED: 503, no match, so the page guard keeps personal data hidden", async () => {
    mocks.state.mockResolvedValue("LOAD_FAILED");
    const response = await GET(request("salt.mac"));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ state: "LOAD_FAILED", match: false });
    expect(mocks.belongs).not.toHaveBeenCalled();
  });

  it("is never cached: dynamic, private no-store, varies by cookie, answers per request", async () => {
    expect(dynamic).toBe("force-dynamic");
    mocks.belongs.mockResolvedValue(true);
    mocks.state.mockResolvedValueOnce("AUTHORIZED").mockResolvedValueOnce("GUEST");
    const first = await GET(request("salt.mac"));
    const second = await GET(request("salt.mac"));
    for (const response of [first, second]) {
      expect(response.headers.get("Cache-Control")).toBe("private, no-cache, no-store");
      expect(response.headers.get("Vary")).toBe("Cookie");
    }
    expect((await first.json()).state).toBe("AUTHORIZED");
    expect((await second.json()).state).toBe("GUEST");
  });
});
