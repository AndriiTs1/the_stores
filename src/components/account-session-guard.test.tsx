import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AccountSessionSync, PersonalContent, PersonalContentView } from "./account-session-guard";
import { getSignOutMessages } from "@/lib/i18n-sign-out";

const locales = ["de", "fr", "it", "en"] as const;
const PII = <p data-testid="pii">SyntheticCustomer customer@example.invalid</p>;

describe("PersonalContentView", () => {
  it.each(locales)("shown (%s): the personal content itself", (locale) => {
    const html = renderToStaticMarkup(
      <PersonalContentView phase="shown" t={getSignOutMessages(locale)}>
        {PII}
      </PersonalContentView>,
    );
    expect(html).toContain("SyntheticCustomer");
  });

  it.each(locales)("verifying (%s): hidden (kept for unsaved input) behind a status message", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <PersonalContentView phase="verifying" t={t}>
        {PII}
      </PersonalContentView>,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain(t.checking);
    expect(html).toContain('<div hidden="" inert="">');
    expect(html.indexOf('<div hidden="" inert="">')).toBeLessThan(html.indexOf("SyntheticCustomer"));
  });

  it.each(locales)("held (%s): hidden and inert (unsaved input kept), an alert and an enabled retry", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <PersonalContentView phase="held" t={t}>
        {PII}
      </PersonalContentView>,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain(t.checkFailed);
    expect(html).toContain(`>${t.retry}</button>`);
    expect(html).not.toContain('role="status"');
    expect(html).toContain('<div hidden="" inert="">');
    expect(html.indexOf('<div hidden="" inert="">')).toBeLessThan(html.indexOf("SyntheticCustomer"));
  });

  it("shown and verifying use the same element, so React keeps the form mounted", () => {
    const t = getSignOutMessages("de");
    const shown = renderToStaticMarkup(<PersonalContentView phase="shown" t={t}>{PII}</PersonalContentView>);
    expect(shown).toBe(`<div>${renderToStaticMarkup(PII)}</div>`);
  });

  it.each(locales)("checking (%s): no personal data, a status message", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <PersonalContentView phase="checking" t={t}>
        {PII}
      </PersonalContentView>,
    );
    expect(html).not.toContain("SyntheticCustomer");
    expect(html).not.toContain("customer@example.invalid");
    expect(html).toContain('role="status"');
    expect(html).toContain(t.checking);
  });

  it.each(locales)("failed (%s): no personal data, an alert and an enabled retry", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <PersonalContentView phase="failed" t={t}>
        {PII}
      </PersonalContentView>,
    );
    expect(html).not.toContain("SyntheticCustomer");
    expect(html).toContain('role="alert"');
    expect(html).toContain(t.checkFailed);
    expect(html).toContain(`type="button"`);
    expect(html).toContain(`>${t.retry}</button>`);
    expect(html).not.toContain("disabled");
  });
});

describe("server render", () => {
  it.each(locales)("PersonalContent (%s): the server's markup is hidden and inert until confirmed, with a status", (locale) => {
    const t = getSignOutMessages(locale);
    const html = renderToStaticMarkup(
      <PersonalContent locale={locale} binding="salt.mac">
        {PII}
      </PersonalContent>,
    );
    expect(html).toBe(
      renderToStaticMarkup(
        <PersonalContentView phase="verifying" t={t}>
          {PII}
        </PersonalContentView>,
      ),
    );
    expect(html).toContain(t.checking);
    expect(html.indexOf('<div hidden="" inert="">')).toBeLessThan(html.indexOf("SyntheticCustomer"));
  });

  it("the binding is not written into the markup", () => {
    const html = renderToStaticMarkup(
      <PersonalContent locale="de" binding="salt.mac">
        {PII}
      </PersonalContent>,
    );
    expect(html).not.toContain("salt.mac");
  });

  it("AccountSessionSync renders nothing", () => {
    expect(renderToStaticMarkup(<AccountSessionSync state="AUTHORIZED" binding="salt.mac" />)).toBe("");
  });
});
