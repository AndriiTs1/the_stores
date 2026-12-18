"use client";

import {
  StorefrontLink as Link,
  useStorefrontNavigation,
} from "@/components/storefront-navigation";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { useCartCountOverride } from "@/components/cart-count";
import { QuantityStepper } from "@/components/quantity-stepper";
import { ProductImage } from "@/components/product-image";
import { OrderSummary } from "@/components/order-summary";
import type { CartLine } from "@/lib/cart";
import { createCartUpdateQueue } from "@/lib/cart-update-queue";
import { isCartSaved } from "@/lib/cart-save-state";
import { optionLabel, type Dict } from "@/lib/i18n";
import { computeCart, formatMoney } from "@/lib/money";
import type { CartState } from "../actions";

const TYPING_DELAY = 400;
const BUTTON_DELAY = 300; // a burst of +/− clicks sends one request with the final value

const maxFor = (l: CartLine) => Math.max(1, Math.min(99, l.available));

export function CartView({
  initialLines,
  locale,
  base,
  currency,
  pricing,
  d,
  closed,
  update,
  formAction,
}: {
  initialLines: CartLine[];
  locale: string;
  base: string;
  currency: string;
  pricing: { shippingFlat: number; freeShippingFrom: number | null; vatRateBp: number };
  d: Dict;
  /** Orders are switched off (no payment set up on this deployment): no way to checkout. */
  closed: boolean;
  update: (input: { variantId: string; quantity: number }) => Promise<CartState>;
  formAction: (formData: FormData) => Promise<void>;
}) {
  const router = useRouter();
  // `lines` = last state confirmed by the server; `draft` = quantities changed on screen but not confirmed yet.
  const [lines, setLines] = useState(initialLines);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inFlight = useRef(new Set<Promise<void>>());
  const failed = useRef(new Map<string, number>());
  const revisions = useRef(new Map<string, number>());
  const pending = useRef(new Map<string, number>());
  const [saveError, setSaveError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updateQueue] = useState(createCartUpdateQueue);
  const { register } = useStorefrontNavigation();

  useEffect(() => {
    return register(() =>
      isCartSaved({
        scheduled: timers.current.size,
        pending: pending.current.size,
        inFlight: inFlight.current.size,
        failed: failed.current.size,
      })
    );
  }, [register]);

  useEffect(() => {
    if (!saving && !saveError) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (
        isCartSaved({
          scheduled: timers.current.size,
          pending: pending.current.size,
          inFlight: inFlight.current.size,
          failed: failed.current.size,
        })
      ) return;

      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [saving, saveError]);

  const shown = lines
    .filter((l) => draft[l.variantId] !== 0)
    .map((l) => {
      const quantity = draft[l.variantId] ?? l.quantity;
      return { ...l, quantity, lineTotal: l.unitPrice * quantity };
    });
  const totals = computeCart(shown, pricing);
  useCartCountOverride(totals.count);

  const send = (variantId: string, quantity: number) => {
    timers.current.delete(variantId);
    const revision = revisions.current.get(variantId) ?? 0;
    pending.current.set(variantId, revision);
    setSaving(true);
    const done = new Promise<void>((resolve) => {
      startTransition(async () => {
        try {
          const res = await updateQueue.enqueue(() =>
            update({ variantId, quantity }),
          );
          setLines(res.lines);
          if (revisions.current.get(variantId) === revision) {
            failed.current.delete(variantId);
            setDraft((prev) => {
              const next = { ...prev };
              delete next[variantId];
              return next;
            });
          }
        } catch {
          if (revisions.current.get(variantId) === revision) {
            failed.current.set(variantId, quantity);
          }
        } finally {
          if (pending.current.get(variantId) === revision) {
            pending.current.delete(variantId);
          }
          setSaveError(failed.current.size > 0);
          setSaving(pending.current.size > 0 || timers.current.size > 0);
          resolve();
        }
      });
    });
    inFlight.current.add(done);
    done.then(() => inFlight.current.delete(done));
  };

  const setQuantity = (line: CartLine, quantity: number, delay: number) => {
    const q = quantity === 0 ? 0 : Math.min(maxFor(line), Math.max(1, quantity));
    revisions.current.set(
      line.variantId,
      (revisions.current.get(line.variantId) ?? 0) + 1,
    );
    failed.current.delete(line.variantId);
    setSaveError(failed.current.size > 0);
    setSaving(true);
    setDraft((prev) => ({ ...prev, [line.variantId]: q }));
    clearTimeout(timers.current.get(line.variantId));
    if (delay === 0) send(line.variantId, q);
    else
      timers.current.set(
        line.variantId,
        setTimeout(() => send(line.variantId, q), delay),
      );
  };

  /** Send waiting changes now and wait for the server (before leaving for checkout). */
  const flush = async () => {
    for (const [variantId, timer] of timers.current) {
      clearTimeout(timer);
      const q = draft[variantId];
      if (q !== undefined) send(variantId, q);
    }
    await Promise.all(inFlight.current);
    return failed.current.size === 0
      && timers.current.size === 0
      && pending.current.size === 0;
  };

  const retry = () => {
    for (const [variantId, quantity] of failed.current) {
      send(variantId, quantity);
    }
  };

  const saveStatus = (
    <>
      {saveError && (
        <div role="alert" className="mb-4 rounded-lg border border-accent/30 bg-accent/5 p-4">
          <p className="text-sm text-accent">{d.cartSaveError}</p>
          <button
            type="button"
            disabled={saving}
            onClick={retry}
            className="mt-2 min-h-11 text-sm font-semibold underline disabled:opacity-50"
          >
            {d.cartRetry}
          </button>
        </div>
      )}
    </>
  );

  if (shown.length === 0) {
    // The page title also when empty (as on the wishlist page): one heading per page for screen readers.
    return (
      <>
      <h1 className="mb-6 page-title">{d.cart}</h1>
      <div className="py-10 text-center">
        {saving && (
          <p role="status" className="mb-3 text-sm text-muted">
            {d.cartSaving}
          </p>
        )}
        {saveStatus}
        {!saving && !saveError && <p className="text-muted">{d.emptyCart}</p>}
        {!saving && !saveError && (
          <Link href={`${base}/${locale}`} className="btn mt-6">
            {d.continueShopping}
          </Link>
        )}
      </div>
      </>
    );
  }

  const overStock = shown.some((l) => l.quantity > l.available);
  const checkoutHref = `${base}/${locale}/checkout`;

  return (
    <div className="mx-auto grid w-full max-w-[1200px] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,42%)] xl:gap-8">
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="page-title">
            {d.cart}
          </h1>
          <span className="text-sm font-medium text-muted tabular-nums">
            ({totals.count})
          </span>
          <span
            role="status"
            aria-live="polite"
            className="relative ml-auto min-w-0 text-right text-xs text-muted sm:text-sm"
          >
            <span aria-hidden="true" className="invisible">
              {d.cartSaving}
            </span>
            {saving && (
              <span className="absolute inset-0">
                {d.cartSaving}
              </span>
            )}
          </span>
        </div>
        {saveStatus}
        {overStock && <p className="mb-4 rounded-md bg-accent/10 px-4 py-3 text-sm text-accent">{d.stockError}</p>}
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((l) => (
            <CartRow
              key={l.variantId}
              line={l}
              d={d}
              href={`${base}/${locale}/p/${l.productSlug}`}
              total={formatMoney(l.lineTotal, locale, currency)}
              formAction={formAction}
              onChange={(q, delay) => setQuantity(l, q, delay)}
            />
          ))}
        </ul>

        <Link
          href={`${base}/${locale}`}
          className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted hover:text-foreground hover:underline"
        >
          <span aria-hidden>←</span>
          {d.continueShopping}
        </Link>
      </div>

      <aside className="h-fit min-w-0 rounded-xl border border-line bg-background p-4 sm:p-6 lg:sticky lg:top-[calc(var(--header-h,108px)+16px)]">
        <OrderSummary variant="fintech" d={d} locale={locale} currency={currency} vatRateBp={pricing.vatRateBp} {...totals} />
        {closed || overStock || saveError || saving ? (
          <span aria-disabled className="btn mt-6 min-h-14 w-full whitespace-normal text-center opacity-40">
            {closed ? d.ordersClosed : d.checkout}
          </span>
        ) : (
          <Link
            href={checkoutHref}
            className="btn btn-accent relative mt-6 min-h-14 w-full whitespace-normal px-12 text-center"
            onClick={(e) => {
              if (failed.current.size > 0) {
                e.preventDefault();
                return;
              }

              if (
                timers.current.size === 0 &&
                inFlight.current.size === 0 &&
                pending.current.size === 0
              ) return;

              e.preventDefault();
              void flush().then((saved) => {
                if (saved) router.push(checkoutHref);
              });
            }}
          >
            {d.checkout}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute right-5 top-1/2 size-5 -translate-y-1/2"
            >
              <path d="M4 12h15m-6-6 6 6-6 6" />
            </svg>
          </Link>
        )}
      </aside>
    </div>
  );
}

function CartRow({
  line,
  d,
  href,
  total,
  formAction,
  onChange,
}: {
  line: CartLine;
  d: Dict;
  href: string;
  total: string;
  formAction: (formData: FormData) => Promise<void>;
  onChange: (quantity: number, delay: number) => void;
}) {
  const q = line.quantity;

  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-x-3 gap-y-2 py-3 max-md:gap-y-0 max-md:py-2 min-[375px]:max-md:grid-cols-[80px_minmax(0,1fr)] sm:grid-cols-[80px_minmax(0,1fr)] sm:gap-x-4 md:max-lg:grid-cols-[80px_minmax(0,1fr)_auto_8rem] md:max-lg:items-center xl:grid-cols-[80px_minmax(0,1fr)_auto_8rem] xl:items-center">
      <Link
        href={href}
        aria-label={line.title}
        className="col-start-1 row-span-2 row-start-1 block rounded-lg max-[359px]:row-span-1 md:max-lg:row-span-1 xl:row-span-1"
      >
        <ProductImage
          src={line.image}
          title={line.title}
          sizes="(min-width: 375px) 80px, 64px"
          className="[&_img]:object-contain"
        />
      </Link>

      <div className="col-start-2 row-start-1 min-w-0">
        <Link href={href} className="font-semibold [overflow-wrap:anywhere] hover:underline">
          {line.title}
        </Link>
        <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">
          {Object.entries(line.options)
            .map(([k, v]) => `${optionLabel(k, d)}: ${v}`)
            .join(" · ")}
        </p>
        {q > line.available && (
          <p className="text-xs text-accent">
            {d.inStock}: {line.available}
          </p>
        )}
        {/* Own form: if it were tied to the stepper form, Enter in the quantity field would "click" it (first submit button). */}
        <form
          action={formAction}
          onSubmit={(e) => {
            e.preventDefault();
            onChange(0, 0);
          }}
          noValidate
        >
          <input type="hidden" name="variantId" value={line.variantId} />
          <button
            name="set"
            value="0"
            className="inline-flex min-h-11 items-center gap-1.5 text-xs text-muted transition-colors hover:text-accent focus-visible:text-accent"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-4 shrink-0"
            >
              <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
            </svg>
            {d.remove}
          </button>
        </form>
      </div>

      {/* A real form, so the cart also works without JavaScript; with JS the stepper handles everything. */}
      <div className="col-start-2 row-start-2 flex min-w-0 flex-wrap max-[359px]:col-span-2 max-[359px]:col-start-1 items-start justify-between gap-x-3 gap-y-1 md:max-lg:contents xl:contents">
      <form className="max-md:[&_.stepper]:w-[136px] max-md:[&_.field]:h-11 max-md:[&_.field>button]:w-11 max-md:[&_.field>input]:text-base md:max-lg:col-start-3 md:max-lg:row-start-1 md:max-lg:translate-y-2.5 xl:col-start-3 xl:row-start-1 xl:translate-y-2.5" action={formAction} onSubmit={(e) => e.preventDefault()} noValidate>
        <input type="hidden" name="variantId" value={line.variantId} />
        {/* First submit button = what Enter in the field triggers without JS (not "−"). */}
        <button type="submit" tabIndex={-1} aria-hidden className="sr-only">
          {d.update}
        </button>
        <QuantityStepper
          value={q}
          max={Math.min(99, line.available)}
          buttonName="set"
          labels={{ decrease: d.decrease, increase: d.increase, quantity: d.quantity, maxAvailable: d.maxAvailable }}
          onChange={(n, kind) => onChange(n, kind === "step" ? BUTTON_DELAY : kind === "type" ? TYPING_DELAY : 0)}
        />
      </form>

      <p className="min-w-0 max-w-full py-2 text-right text-sm font-semibold max-md:text-base tabular-nums [overflow-wrap:anywhere] sm:text-base md:max-lg:col-start-4 md:max-lg:row-start-1 xl:col-start-4 xl:row-start-1">{total}</p>
      </div>
    </li>
  );
}
