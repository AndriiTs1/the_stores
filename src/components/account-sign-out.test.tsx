import { Children, type ButtonHTMLAttributes, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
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

/** The <button> element the view renders (its props, as React will apply them). */
function buttonOf(view: ReactElement): ReactElement<ButtonHTMLAttributes<HTMLButtonElement>> {
  const wrapper = view as ReactElement<{ children: ReactElement[] }>;
  const [button] = Children.toArray(wrapper.props.children) as ReactElement<ButtonHTMLAttributes<HTMLButtonElement>>[];
  expect(button.type).toBe("button");
  return button;
}

describe("AccountSignOutView states", () => {
  it.each(locales)("pending (%s): aria-disabled, never disabled (keeps the keyboard focus), busy, progress text", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <AccountSignOutView t={t} pending error={null} errorId="e" className="btn" />,
    );
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(t.signingOut);
  });

  it("pending: activation does nothing (no click handler: mouse, Enter and Space)", () => {
    const onClick = vi.fn();
    const t = getSignOutMessages("de");
    const pending = buttonOf(AccountSignOutView({ t, pending: true, error: null, errorId: "e", className: "btn", onClick }));
    expect(pending.props.onClick).toBeUndefined();
    expect(pending.props.disabled).toBeUndefined();
    const idle = buttonOf(AccountSignOutView({ t, pending: false, error: null, errorId: "e", className: "btn", onClick }));
    expect(idle.props.onClick).toBe(onClick);
    expect(idle.props["aria-disabled"]).toBeUndefined();
  });

  it("pending keeps the look the parents give disabled: .btn fades and refuses the pointer, the menu row mutes and waits", () => {
    const t = getSignOutMessages("de");
    const button = buttonOf(AccountSignOutView({ t, pending: true, error: null, errorId: "e", className: "btn btn-ghost w-full" }));
    expect(button.props.className).toBe("btn btn-ghost w-full cursor-not-allowed opacity-40!");
    const menu = buttonOf(AccountSignOutView({ t, pending: true, error: null, errorId: "e", className: "flex w-full", icon: <svg /> }));
    expect(menu.props.className).toBe("flex w-full cursor-wait text-muted");
    const idle = buttonOf(AccountSignOutView({ t, pending: false, error: null, errorId: "e", className: "btn btn-ghost" }));
    expect(idle.props.className).toBe("btn btn-ghost");
  });

  for (const locale of locales) {
    it.each(errors)(`error %s (${locale}): enabled for retry, announced and linked`, (error) => {
      const t = getSignOutMessages(locale);
      const html = renderToStaticMarkup(
        <AccountSignOutView t={t} pending={false} error={error} errorId="sign-out-error" className="btn" />,
      );
      expect(html).not.toContain("disabled"); // neither disabled nor aria-disabled: a retry is possible
      expect(html).toContain('aria-describedby="sign-out-error"');
      expect(html).toContain('role="alert"');
      expect(html).toContain(t[error]);
      expect(html).toContain(`>${t.signOut}</button>`);
    });
  }
});
