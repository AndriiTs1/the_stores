"use client";

import { StorefrontLink as Link } from "@/components/storefront-navigation";
import { Handbag } from "@phosphor-icons/react";
import { createContext, useContext, useEffect, useRef, useState } from "react";

/**
 * Header cart counter. The server renders the count from the cookie; the cart page
 * overrides it with its optimistic count so the header changes on every +/− at once.
 */
const CartCountContext = createContext<{
  server: number;
  override: number | null;
  setOverride: (n: number | null) => void;
}>({ server: 0, override: null, setOverride: () => {} });

export function CartCountProvider({ count, children }: { count: number; children: React.ReactNode }) {
  const [override, setOverride] = useState<number | null>(null);
  return (
    <CartCountContext.Provider value={{ server: count, override, setOverride }}>{children}</CartCountContext.Provider>
  );
}

/**
 * Outline bag in the text colour like the other header icons, inside a 44×44 tap area; red badge top-right,
 * hidden at 0, "99+" above 99.
 * aria-label in the page language with the right plural form (Intl.PluralRules: fr 0 and 1 are "one").
 * The badge pulses briefly when the count changes (only if the user allows motion).
 */
export function CartButton({
  href,
  locale,
  labels,
}: {
  href: string;
  locale: string;
  labels: { one: string; other: string };
}) {
  const { server, override } = useContext(CartCountContext);
  const n = override ?? server;
  const label = (new Intl.PluralRules(locale).select(n) === "one" ? labels.one : labels.other).replace(
    "{n}",
    String(n),
  );

  const badge = useRef<HTMLSpanElement>(null);
  const previous = useRef(n);
  useEffect(() => {
    if (previous.current === n) return;
    previous.current = n;
    if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    badge.current?.animate([{ transform: "scale(1)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }], {
      duration: 200,
      easing: "ease-out",
    });
  }, [n]);

  return (
    <Link
      href={href}
      aria-label={label}
      className="group relative inline-flex size-11 items-center justify-center rounded-full text-foreground"
    >
      {/* Badge is positioned against the 22px icon (overlapping its top-right corner), not the 44px tap area. */}
      <span className="relative inline-flex transition group-hover:opacity-70">
        <Handbag aria-hidden size={22} weight="bold" />
        <span
          ref={badge}
          aria-hidden
          className={`absolute -right-2.5 -top-2 h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold leading-none tabular-nums text-accent-ink ${
            n > 0 ? "inline-flex" : "hidden"
          }`}
        >
          {n > 99 ? "99+" : n}
        </span>
      </span>
    </Link>
  );
}

/** Show `count` in the header while the calling component is mounted. */
export function useCartCountOverride(count: number) {
  const { setOverride } = useContext(CartCountContext);
  useEffect(() => {
    setOverride(count);
  }, [count, setOverride]);
  useEffect(() => () => setOverride(null), [setOverride]);
}
