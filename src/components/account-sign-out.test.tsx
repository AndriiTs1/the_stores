import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountSignOutButton, AccountSignOutView } from "./account-sign-out";
import { getSignOutMessages } from "@/lib/i18n-sign-out";
import type { SignOutError } from "@/lib/sign-out-client";

const locales = ["de", "fr", "it", "en"] as const;
const errors: SignOutError[] = ["unconfirmed", "serviceUnavailable", "unexpected", "connection"];

describe("sign-out messages", () => {
  it("has the same non-empty keys in all four languages", () => {
    const keys = Object.keys(getSignOutMessages("en")).sort();
    for (const locale of locales) {
      const messages = getSignOutMessages(locale);
      expect(Object.keys(messages).sort(), locale).toEqual(keys);
      for (const value of Object.values(messages)) expect(value.trim(), locale).not.toBe("");
    }
  });

  it("labels the action in each language", () => {
    expect(locales.map((l) => getSignOutMessages(l).signOut)).toEqual(["Abmelden", "Se déconnecter", "Esci", "Sign out"]);
  });
});

describe("AccountSignOutButton", () => {
  it.each(locales)("renders an enabled button labelled for %s", (locale) => {
    const html = renderToStaticMarkup(
      <AccountSignOutButton locale={locale} redirectTo={`/s/demo/${locale}/account`} className="btn" />,
    );
    expect(html).toContain(`>${getSignOutMessages(locale).signOut}</button>`);
    expect(html).toContain('type="button"');
    expect(html).not.toContain("disabled");
    expect(html).toContain('aria-busy="false"');
    expect(html).not.toContain('role="alert"');
  });
});

describe("AccountSignOutView states", () => {
  it.each(locales)("pending (%s): disabled, busy, progress text", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <AccountSignOutView t={t} pending error={null} errorId="e" className="btn" />,
    );
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(t.signingOut);
  });

  for (const locale of locales) {
    it.each(errors)(`error %s (${locale}): enabled for retry, announced and linked`, (error) => {
      const t = getSignOutMessages(locale);
      const html = renderToStaticMarkup(
        <AccountSignOutView t={t} pending={false} error={error} errorId="sign-out-error" className="btn" />,
      );
      expect(html).not.toContain("disabled");
      expect(html).toContain('aria-describedby="sign-out-error"');
      expect(html).toContain('role="alert"');
      expect(html).toContain(t[error]);
      expect(html).toContain(`>${t.signOut}</button>`);
    });
  }
});
