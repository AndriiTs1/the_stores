import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/s/[site]/[locale]/account/actions", () => ({
  saveCustomerProfileAction: vi.fn(),
}));

import {
  AccountDetailsForm,
  fieldsMatch,
  RESTORABLE_FIELDS,
  RESTORE_WATCH_MS,
  runTrustedInitialization,
  type TrustedInitialization,
} from "./account-details-form";

const values: { firstName: string; lastName: string; salutation: "ms"; email: string; phone: string; country: "CH"; city: string; zip: string; street: string; addressDetails: string } = {
  firstName: "Bea",
  lastName: "Beta",
  salutation: "ms",
  email: "b@example.invalid",
  phone: "",
  country: "CH",
  city: "Wien",
  zip: "1010",
  street: "Street 2",
  addressDetails: "Flat B",
};

const labels = {
  contact: "Kontakt",
  salutation: "Anrede",
  salutationMr: "Herr",
  salutationMs: "Frau",
  addressDetails: "Adresszusatz",
  shipping: "Adresse",
  email: "E-Mail",
  phone: "Telefon",
  name: "Name",
  address: "Adresse",
  zip: "PLZ",
  city: "Ort",
  country: "Land",
};

describe("server HTML", () => {
  it.each(["de", "fr", "it", "en"] as const)("(%s) the form is hidden and inert until initialised, layout kept", (locale) => {
    const html = renderToStaticMarkup(
      <AccountDetailsForm
        locale={locale}
        labels={labels}
        countries={[{ code: "CH", available: true } as never]}
        previewNote=""
        initialValues={values}
        canSave
        viewBinding="binding"
      />,
    );
    const container = html.slice(0, html.indexOf(">") + 1);
    expect(container).toContain('style="visibility:hidden"');
    expect(container).toContain('inert=""');
    expect(container).toContain('aria-busy="true"');
    expect(container).toContain('data-form-ready="false"');
    // The fields are there (space kept), with the standard autocomplete hints.
    for (const name of RESTORABLE_FIELDS) expect(html).toContain(`name="${name}"`);
    for (const hint of ["given-name", "family-name", "email", "postal-code", "address-level2", "address-line1", "address-line2"]) {
      expect(html, hint).toMatch(new RegExp(`autocomplete="${hint}"`, "i"));
    }
    expect(html).not.toMatch(/autocomplete="off"/i);
  });
});

describe("fieldsMatch", () => {
  const form = (fields: Record<string, string[]>) =>
    ({
      querySelectorAll: (selector: string) => {
        const name = /name="([^"]+)"/.exec(selector)![1];
        return (fields[name] ?? []).map((value) => ({ value }));
      },
    }) as unknown as HTMLFormElement;
  const all = (v: Record<string, string>) => Object.fromEntries(RESTORABLE_FIELDS.map((n) => [n, [v[n] ?? ""]]));

  it("true when every free-text field shows the form value", () => {
    expect(fieldsMatch(form(all(values)), values)).toBe(true);
  });

  it.each(RESTORABLE_FIELDS)("false when %s shows something else (a restored value)", (name) => {
    expect(fieldsMatch(form({ ...all(values), [name]: ["other customer"] }), values)).toBe(false);
  });

  it("false without a form", () => {
    expect(fieldsMatch(null, values)).toBe(false);
  });
});

function harness({ matches = [true], loadedAt = 0 }: { matches?: boolean[]; loadedAt?: number } = {}) {
  const log: string[] = [];
  let clock = 0;
  let cancelled = false;
  let loadResolve!: () => void;
  const loaded = new Promise<void>((r) => (loadResolve = r));
  const queue = [...matches];
  let touched = false;
  const d: TrustedInitialization = {
    interacted: () => touched,
    loaded: () => { log.push("wait-load"); return loaded; },
    nextTask: async () => { log.push("task"); },
    nextFrame: async () => { clock += 16; log.push("frame"); },
    reset: () => log.push("reset"),
    matches: () => { const m = queue.length > 1 ? queue.shift()! : queue[0]; log.push(`matches=${m}`); return m; },
    setReady: (r) => log.push(`ready=${r}`),
    now: () => clock,
    cancelled: () => cancelled,
  };
  if (loadedAt === 0) loadResolve();
  return { d, log, load: () => loadResolve(), cancel: () => (cancelled = true), touch: () => (touched = true), queue };
}

describe("runTrustedInitialization", () => {
  it("does nothing before loading is over: no reset, nothing shown", async () => {
    const h = harness({ loadedAt: 1 });
    const run = runTrustedInitialization(h.d);
    await Promise.resolve();
    expect(h.log).toEqual(["wait-load"]);
    h.cancel();
    h.load();
    await run;
    expect(h.log).not.toContain("reset");
    expect(h.log).not.toContain("ready=true");
  });

  it("resets to the trusted values after loading, checks a frame later, then shows", async () => {
    const h = harness({ matches: [true] });
    await runTrustedInitialization(h.d);
    expect(h.log.slice(0, 7)).toEqual(["wait-load", "task", "frame", "reset", "frame", "matches=true", "ready=true"]);
  });

  it("restored values that survive a reset keep it hidden until a reset sticks", async () => {
    const h = harness({ matches: [false, false, true] });
    await runTrustedInitialization(h.d);
    const shown = h.log.indexOf("ready=true");
    expect(h.log.slice(0, shown).filter((l) => l === "reset")).toHaveLength(3);
  });

  it("never shows when the fields never hold the trusted values (fail-closed)", async () => {
    const h = harness({ matches: [false] });
    await runTrustedInitialization(h.d);
    expect(h.log).not.toContain("ready=true");
    expect(h.log.filter((l) => l === "reset")).toHaveLength(5);
  });

  it("a late restore after showing hides the form, resets and shows it again", async () => {
    const h = harness({ matches: [true, true, false, true] });
    await runTrustedInitialization(h.d);
    const sequence = h.log.filter((l) => l.startsWith("ready") || l === "reset");
    expect(sequence.slice(0, 5)).toEqual(["reset", "ready=true", "ready=false", "reset", "ready=true"]);
  });

  it("the customer's own typing (form state follows the field) never hides it", async () => {
    const h = harness({ matches: [true] });
    await runTrustedInitialization(h.d);
    expect(h.log.filter((l) => l === "ready=false")).toHaveLength(0);
  });

  it("stops watching at the customer's first touch: their typing, paste or autofill is never reset", async () => {
    const h = harness({ matches: [true, true, true, false] });
    const original = h.d.nextFrame;
    let frames = 0;
    h.d.nextFrame = async () => { await original(); if (++frames === 3) h.touch(); };
    await runTrustedInitialization(h.d);
    expect(h.log.filter((l) => l === "ready=false")).toHaveLength(0);
    expect(h.log.filter((l) => l === "reset")).toHaveLength(1);
    expect(h.log.filter((l) => l === "frame").length).toBeLessThan(6);
  });

  it("shows exactly once and never cycles when nothing changes", async () => {
    const h = harness({ matches: [true] });
    await runTrustedInitialization(h.d);
    expect(h.log.filter((l) => l.startsWith("ready"))).toEqual(["ready=true"]);
  });

  it("stops watching after RESTORE_WATCH_MS", async () => {
    const h = harness({ matches: [true] });
    await runTrustedInitialization(h.d);
    const frames = h.log.filter((l) => l === "frame").length;
    expect(frames * 16).toBeGreaterThanOrEqual(RESTORE_WATCH_MS);
    expect(frames * 16).toBeLessThan(RESTORE_WATCH_MS + 16 * 4);
  });

  it("an unmount during initialisation (StrictMode, navigation) never shows the form", async () => {
    const h = harness({ matches: [true] });
    const original = h.d.nextFrame;
    h.d.nextFrame = async () => { await original(); h.cancel(); };
    await runTrustedInitialization(h.d);
    expect(h.log).not.toContain("ready=true");
  });
});
