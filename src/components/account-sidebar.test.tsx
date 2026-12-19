import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountSidebar } from "./account-sidebar";
import { getSignOutMessages } from "@/lib/i18n-sign-out";

const locales = ["de", "fr", "it", "en"] as const;
const settings = { de: "Einstellungen", fr: "Paramètres", it: "Impostazioni", en: "Settings" };

describe.each(locales)("AccountSidebar (%s)", (locale) => {
  const t = getSignOutMessages(locale);

  it("signing out is the last item, in its own group after the settings", () => {
    const html = renderToStaticMarkup(
      <AccountSidebar locale={locale} label="Account" signOutTo={`/s/demo/${locale}/account`} />,
    );
    const settingsAt = html.indexOf(settings[locale]);
    const signOutAt = html.indexOf(`>${t.signOut}</span></button>`);
    expect(settingsAt).toBeGreaterThan(-1);
    expect(signOutAt).toBeGreaterThan(settingsAt);
    expect(html.slice(signOutAt)).not.toContain("<li");
    // Its own group: a separated block of its own, a real button (keyboard), not one of the menu's list items.
    expect(html.slice(settingsAt, signOutAt)).toContain('<div class="border-t border-line py-4"><div class="space-y-2"><button type="button"');
    expect(html).toContain("min-h-11");
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it("the other seven items are unchanged", () => {
    const withButton = renderToStaticMarkup(
      <AccountSidebar locale={locale} label="Account" signOutTo={`/s/demo/${locale}/account`} />,
    );
    const without = renderToStaticMarkup(<AccountSidebar locale={locale} label="Account" />);
    expect(withButton.startsWith(without.replace("</nav>", ""))).toBe(true);
    expect(without.match(/<li/g)).toHaveLength(7);
    expect(without.match(/aria-current="page"/g)).toHaveLength(1);
    expect(without.match(/aria-disabled="true"/g)).toHaveLength(6);
    expect(without).not.toContain("<button");
  });
});
