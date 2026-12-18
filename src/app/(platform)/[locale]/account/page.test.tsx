import { describe, expect, it, vi } from "vitest";

// The shared screen itself is tested with the store page (s/[site]/[locale]/account/page.test.tsx).
vi.mock("@/components/account-screen", () => ({ AccountScreen: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import { AccountScreen } from "@/components/account-screen";
import PlatformAccountPage from "./page";

type Element = { props: { children: { type: unknown; props: Record<string, unknown> } } };

const page = (locale: string, mode?: string) =>
  PlatformAccountPage({
    params: Promise.resolve({ locale }),
    searchParams: Promise.resolve(mode ? { mode } : {}),
  }) as Promise<unknown> as Promise<Element>;

describe("platform /<locale>/account", () => {
  it.each(["de", "fr", "it", "en"])("%s: the store's Account screen, for the platform", async (locale) => {
    const screen = (await page(locale)).props.children;
    expect(screen.type).toBe(AccountScreen);
    expect(screen.props).toEqual({ locale, base: "", returnTo: `/${locale}/account`, mode: undefined });
  });

  it("passes the registration tab through", async () => {
    expect((await page("en", "register")).props.children.props.mode).toBe("register");
  });

  it("another language: 404", async () => {
    await expect(page("ru")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
