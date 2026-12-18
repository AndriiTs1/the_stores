import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountPanelState } from "@/lib/account-panel-state";

const mocks = vi.hoisted(() => ({ state: vi.fn<() => Promise<AccountPanelState>>() }));

vi.mock("@/lib/account-panel-state", () => ({ getAccountPanelState: mocks.state }));
vi.mock("@/lib/registration-preview", () => ({ isRegistrationPreviewVisible: async () => true }));
vi.mock("@/components/storefront-navigation", () => ({
  StorefrontLink: (props: React.ComponentProps<"a"> & { prefetch?: boolean }) =>
    React.createElement("a", { ...props, prefetch: undefined }),
}));

import { AccountPanelEntry } from "./account-panel-entry";
import { getSignOutMessages } from "@/lib/i18n-sign-out";

const locales = ["de", "fr", "it", "en"] as const;
const account = { de: "Mein Konto", fr: "Mon compte", it: "Il mio account", en: "My account" };

const render = async (locale: (typeof locales)[number]) =>
  renderToStaticMarkup(await AccountPanelEntry({ base: "/s/demo", locale }));

beforeEach(() => {
  mocks.state.mockReset();
});

describe.each(locales)("account panel (%s)", (locale) => {
  const t = getSignOutMessages(locale);

  it("signed in: a 48px ghost sign-out button under the account link", async () => {
    mocks.state.mockResolvedValue("AUTHORIZED");
    const html = await render(locale);
    const accountAt = html.indexOf(`>${account[locale]}</a>`);
    const signOutAt = html.indexOf(`>${t.signOut}</button>`);
    expect(accountAt).toBeGreaterThan(-1);
    expect(signOutAt).toBeGreaterThan(accountAt);
    const button = html.slice(html.lastIndexOf("<button", signOutAt), signOutAt);
    expect(button).toContain("min-h-12");
    expect(button).toContain("btn-ghost");
    expect(button).toContain("w-full");
    expect(button).toContain('type="button"');
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it.each(["GUEST", "EMAIL_NOT_VERIFIED", "LOAD_FAILED"] as const)("%s: no sign-out button", async (state) => {
    mocks.state.mockResolvedValue(state);
    const html = await render(locale);
    expect(html).not.toContain(t.signOut);
    expect(html).not.toContain("<button");
  });
});
