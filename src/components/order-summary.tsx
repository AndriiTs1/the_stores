import type { Dict } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";

export function OrderSummary({
  d,
  locale,
  currency,
  subtotal,
  shipping,
  total,
  vatAmount,
  vatRateBp,
  variant = "default",
  showHeading = true,
  shippingMethodInfo,
}: {
  d: Dict;
  locale: string;
  currency: string;
  subtotal: number;
  shipping: number;
  total: number;
  vatAmount: number;
  vatRateBp: number;
  variant?: "default" | "fintech" | "premium";
  showHeading?: boolean;
  shippingMethodInfo?: string;
}) {
  const fmt = (n: number) => formatMoney(n, locale, currency);

  const premium = variant === "premium";

  if (variant === "fintech" || premium) {
    const heading: Record<string, string> = {
      de: "Bestellübersicht",
      fr: "Récapitulatif",
      it: "Riepilogo ordine",
      en: "Order summary",
    };

    const itemRow =
      "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 [&>dt]:min-w-0 [&>dt]:[overflow-wrap:anywhere] [&>dd]:text-right";

    return (
      <section className={premium ? "min-w-0 font-sans" : "min-w-0"}>
        {showHeading && (
          <h2 className="border-b border-line pb-4 font-sans text-lg font-semibold tracking-tight sm:text-xl">
            {heading[locale] ?? heading.en}
          </h2>
        )}

        <dl className={`${premium ? "space-y-5" : "space-y-4"} text-sm sm:text-base ${showHeading ? "pt-6" : ""}`}>
          <div className={itemRow}>
            <dt className="text-muted">{d.subtotal}</dt>
            <dd className="font-medium tabular-nums">
              {fmt(subtotal)}
            </dd>
          </div>

          <div className={premium ? `${itemRow} items-center border-y border-line py-5` : itemRow}>
            {premium && shippingMethodInfo ? (
              <dt className="flex min-w-0 items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-6"
                  >
                    <path d="M1 4h14v13H1zM15 8h4l4 4v5h-8z" />
                    <circle cx="5.5" cy="18" r="2.5" />
                    <circle cx="18.5" cy="18" r="2.5" />
                  </svg>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">
                    {shippingMethodInfo.split(" · ")[0]}
                  </span>
                  <span className="mt-1 block text-xs text-muted">
                    {d.shipping}
                  </span>
                </span>
              </dt>
            ) : (
            <dt className="text-muted">
              {d.shipping}
              {shippingMethodInfo && (
                <span className="mt-1 flex items-start gap-2 text-sm text-foreground">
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
                    <path d="M1 4h14v13H1zM15 8h4l4 4v5h-8z" />
                    <circle cx="5.5" cy="18" r="2.5" />
                    <circle cx="18.5" cy="18" r="2.5" />
                  </svg>
                  <span className="min-w-0">
                    {shippingMethodInfo}
                  </span>
                </span>
              )}
            </dt>
            )}
            <dd className={
              shipping === 0
                ? "font-medium text-[#16855b]"
                : "font-medium tabular-nums"
            }>
              {shipping === 0 ? d.free : fmt(shipping)}
            </dd>
          </div>

          <div className={itemRow}>
            <dt className="text-sm text-muted">
              {d.vatIncluded} {(vatRateBp / 100).toFixed(1)}%
            </dt>
            <dd className={premium ? "text-sm font-medium tabular-nums" : "text-sm tabular-nums"}>
              {fmt(vatAmount)}
            </dd>
          </div>

          <div className={premium ? "mt-6 min-w-0 rounded-xl bg-surface p-6" : "mt-6 min-w-0 rounded-lg bg-surface p-5 sm:p-6"}>
            <dt className="mb-2 text-sm font-medium text-muted">
              {d.total}
            </dt>
            <dd className={`flex flex-wrap items-baseline ${premium ? "justify-start" : "justify-between"} gap-x-3 gap-y-1 ${premium ? "text-[clamp(2rem,3.5vw,2.75rem)]" : "text-[clamp(1.75rem,3vw,2.5rem)]"} font-semibold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere]`}>
              {currency === "CHF" ? (
                <>
                  <span className="min-w-0 max-w-full">
                    {new Intl.NumberFormat("de-CH", {
                      style: "currency",
                      currency,
                      minimumFractionDigits: 2,
                    })
                      .formatToParts(total / 100)
                      .filter((part) => part.type !== "currency")
                      .map((part) => part.value)
                      .join("")
                      .trim()}
                  </span>
                  <span className="text-base font-medium text-muted sm:text-lg">
                    {currency}
                  </span>
                </>
              ) : (
                fmt(total)
              )}
            </dd>
          </div>
        </dl>
      </section>
    );
  }

  // Amount column has a fixed width, so labels in another language never move the numbers.
  const row = "grid grid-cols-[minmax(0,1fr)_8rem] gap-3";
  return (
    <dl className="space-y-2 text-sm">
      <div className={row}>
        <dt>{d.subtotal}</dt>
        <dd className="num">{fmt(subtotal)}</dd>
      </div>
      <div className={row}>
        <dt>{d.shipping}</dt>
        <dd className="num">{shipping === 0 ? d.free : fmt(shipping)}</dd>
      </div>
      <div className={`${row} border-t border-line pt-3 text-base font-bold`}>
        <dt>{d.total}</dt>
        <dd className="num">{fmt(total)}</dd>
      </div>
      <div className={`${row} text-xs text-muted`}>
        <dt>
          {d.vatIncluded} {(vatRateBp / 100).toFixed(1)}%
        </dt>
        <dd className="num">{fmt(vatAmount)}</dd>
      </div>
    </dl>
  );
}
