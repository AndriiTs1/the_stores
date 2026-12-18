import Link from "next/link";

const previewWordmarks: Record<string, string> = {
  AVENUE: "font-serif font-normal tracking-[0.08em]",
  ATELIER: "font-serif font-normal tracking-wide",
  STUDIO: "font-sans font-semibold tracking-[0.12em]",
  MAISON: "font-serif font-normal tracking-wider",
  ESSENTIAL: "font-sans font-medium tracking-wide",
  FORM: "font-display font-bold tracking-tight",
  MONO: "font-mono font-medium tracking-widest",
  MODERN: "font-sans font-light tracking-wider",
  SIGNATURE: "font-serif font-normal italic",
  "ÉDITION": "font-serif font-normal tracking-wide",
  ORIGIN: "font-sans font-semibold tracking-widest",
  COLLECTION: "font-sans font-medium tracking-wide",
};

export type OutletStoreCardData = {
  name: string;
  description: string;
  href?: string;
};

export function OutletStoreCard({
  store,
  actionLabel,
  preview = false,
}: {
  store: OutletStoreCardData;
  actionLabel: string;
  /** Design preview (local development or demo mode): sample wordmarks per store name. */
  preview?: boolean;
}) {
  const classes =
    "relative isolate flex aspect-[16/10] min-h-24 min-w-0 items-center justify-center overflow-hidden rounded-lg border border-[#e8e6e2] bg-[#faf9f7] p-3 text-center sm:p-4";

  const content = (
    <span className={`max-w-full [overflow-wrap:anywhere] text-[clamp(12px,3.6vw,16px)] uppercase leading-tight text-neutral-950 sm:text-lg md:text-[clamp(14px,1.6vw,18px)] xl:text-xl ${
        preview
          ? previewWordmarks[store.name] ??
            "font-display font-bold tracking-tight"
          : "font-display font-bold tracking-tight"
      }`}>
      {store.name}
    </span>
  );

  return (
    <article className="min-w-0">
      {store.href ? (
        <Link
          href={store.href}
          aria-label={`${actionLabel}: ${store.name}`}
          className={`${classes} group cursor-pointer transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out hover:border-[#aaa49b] hover:bg-white hover:shadow-[0_8px_24px_rgba(0,0,0,0.09)] motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.98] active:bg-[#efede8] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950`}
        >
          {content}

          <span
            aria-hidden="true"
            className="absolute bottom-2.5 right-2.5 text-neutral-500 transition-colors duration-200 group-hover:text-neutral-950 sm:bottom-3 sm:right-3"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          </span>
        </Link>
      ) : (
        <div className={classes}>
          {content}
        </div>
      )}
    </article>
  );
}
