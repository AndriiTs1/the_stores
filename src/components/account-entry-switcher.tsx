"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { AccountRegistrationForm } from "@/components/account-registration-form";

type Locale = "de" | "fr" | "it" | "en";

const copy = {
  de: {
    login: "Anmelden",
    access: "Kontozugang",
    register: "Konto erstellen",
    back: "Zurück zur Anmeldung",
    title: "Neues Konto erstellen",
    description: "Die Registrierung wird vorbereitet.",
  },
  fr: {
    login: "Se connecter",
    access: "Accès au compte",
    register: "Créer un compte",
    back: "Retour à la connexion",
    title: "Créer un nouveau compte",
    description: "L'inscription est en préparation.",
  },
  it: {
    login: "Accedi",
    access: "Accesso all’account",
    register: "Crea un account",
    back: "Torna all'accesso",
    title: "Crea un nuovo account",
    description: "La registrazione è in preparazione.",
  },
  en: {
    login: "Sign in",
    access: "Account access",
    register: "Create account",
    back: "Back to sign in",
    title: "Create a new account",
    description: "Registration is being prepared.",
  },
} as const;

type Mode = "login" | "register";

/**
 * Both modes stay mounted in one grid cell: the cell is as tall as the taller one, so switching moves neither the
 * heading nor the tabs. The inactive one is invisible and inert (no focus, no screen reader). On short screens it
 * leaves the layout instead (no reserved empty space under the shorter form); the content is top-aligned there.
 */
const HIDDEN_PANEL = "invisible opacity-0 [@media(max-height:699px)]:hidden";

/**
 * One frame for both forms: a card once the 450px card (400px form + 24px padding) fits, flat and full width (max 400px) below that.
 * Both panels stretch to the shared cell and the card fills its panel, so the card keeps one outline in both modes;
 * the content stays at the top of it.
 */
const CARD =
  "mx-auto h-full w-full max-w-[400px] @min-[450px]:max-w-none @min-[450px]:rounded-xl @min-[450px]:border @min-[450px]:border-line @min-[450px]:bg-background @min-[450px]:p-6";

/**
 * Browsers scroll a focused control into view on their own, but WebKit and Firefox sometimes leave it under the
 * sticky header; one more "nearest" scroll after focus settles it. Both honour the page's scroll padding (below).
 */
function revealFocused(event: FocusEvent<HTMLElement>) {
  const target = event.target;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => target.scrollIntoView({ block: "nearest", inline: "nearest" })),
  );
}

function stacked(active: boolean) {
  return `[grid-area:1/1] min-w-0 transition-opacity duration-150 motion-reduce:transition-none ${
    active ? "opacity-100" : HIDDEN_PANEL
  }`;
}

export function AccountEntrySwitcher({
  locale,
  returnTo,
  base,
  heading,
  subtitles,
  registrationAvailable,
}: {
  locale: Locale;
  returnTo: string;
  base: string;
  heading: ReactNode;
  subtitles: Record<Mode, string>;
  /** Registration is not connected yet: it is shown only in guarded local development (decision D4). */
  registrationAvailable: boolean;
}) {
  const [mode, setMode] = useState<Mode>("login");
  const t = copy[locale];
  const id = useId();
  const tabs = useRef<Record<Mode, HTMLButtonElement | null>>({ login: null, register: null });
  const tabId = (key: Mode) => `${id}-tab-${key}`;
  const panelId = (key: Mode) => `${id}-panel-${key}`;

  // Tabs pattern: one tab stop; arrows, Home and End move between the tabs and switch the mode.
  function onTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    const order: Mode[] = ["login", "register"];
    const index = order.indexOf(mode);
    const next =
      event.key === "ArrowRight" ? order[(index + 1) % order.length]
      : event.key === "ArrowLeft" ? order[(index + order.length - 1) % order.length]
      : event.key === "Home" ? order[0]
      : event.key === "End" ? order[order.length - 1]
      : null;
    if (!next) return;
    event.preventDefault();
    setMode(next);
    tabs.current[next]?.focus();
  }

  // Browsers' own focus scrolling honours the page's scroll padding: keep focused fields clear of the sticky
  // header (and of the phone bottom bar) while this screen is open, then restore whatever was there before.
  useEffect(() => {
    const style = document.documentElement.style;
    const previous = [style.scrollPaddingTop, style.scrollPaddingBottom];
    style.scrollPaddingTop = "calc(var(--header-h, 0px) + 1rem)";
    style.scrollPaddingBottom = window.matchMedia("(width < 48rem)").matches
      ? "calc(56px + env(safe-area-inset-bottom) + 1rem)"
      : "1rem";
    return () => {
      [style.scrollPaddingTop, style.scrollPaddingBottom] = previous;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        {heading}
        <div className="grid">
          {(registrationAvailable ? (["login", "register"] as const) : (["login"] as const)).map((key) => (
            <p
              key={key}
              className={`[grid-area:1/1] text-sm leading-relaxed text-muted ${
                mode === key ? "" : "invisible"
              }`}
            >
              {subtitles[key]}
            </p>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {registrationAvailable && (
        <div
          className="mx-auto grid w-full max-w-[400px] grid-cols-2 rounded-xl border border-line bg-surface p-1 @min-[450px]:max-w-none"
          role="tablist"
          aria-label={t.access}
        >
          <button
            ref={(element) => { tabs.current.login = element; }}
            type="button"
            role="tab"
            id={tabId("login")}
            aria-controls={panelId("login")}
            aria-selected={mode === "login"}
            tabIndex={mode === "login" ? 0 : -1}
            onKeyDown={onTabKey}
            onClick={() => setMode("login")}
            className={`min-h-11 rounded-lg px-2 py-1.5 text-sm leading-tight font-semibold [overflow-wrap:anywhere] transition-colors ${
              mode === "login"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            }`}
          >
            {t.login}
          </button>

          <button
            ref={(element) => { tabs.current.register = element; }}
            type="button"
            role="tab"
            id={tabId("register")}
            aria-controls={panelId("register")}
            aria-selected={mode === "register"}
            tabIndex={mode === "register" ? 0 : -1}
            onKeyDown={onTabKey}
            onClick={() => setMode("register")}
            className={`min-h-11 rounded-lg px-2 py-1.5 text-sm leading-tight font-semibold [overflow-wrap:anywhere] transition-colors ${
              mode === "register"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted hover:text-foreground"
            }`}
          >
            {t.register}
          </button>
        </div>
        )}

        <div className="grid" onFocus={revealFocused}>
          <section
            role={registrationAvailable ? "tabpanel" : undefined}
            id={registrationAvailable ? panelId("login") : undefined}
            aria-labelledby={registrationAvailable ? tabId("login") : undefined}
            inert={mode !== "login"}
            className={stacked(mode === "login")}
          >
            <div className={CARD}>
              <LoginForm
                variant="storefront"
                locale={locale}
                returnTo={returnTo}
              />
            </div>
          </section>

          {registrationAvailable && (
          <section
            role="tabpanel"
            id={panelId("register")}
            aria-labelledby={tabId("register")}
            inert={mode !== "register"}
            className={stacked(mode === "register")}
          >
            <div className={CARD}>
              <AccountRegistrationForm
                locale={locale}
                legalUrls={{
                  terms: `${base}/${locale}/info/agb`,
                  privacy: `${base}/${locale}/info/datenschutz`,
                }}
              />
            </div>
          </section>
          )}
        </div>
      </div>
    </div>
  );
}
