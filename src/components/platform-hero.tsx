import Image from "next/image";
import { Suspense } from "react";
import { LineSwitcher } from "@/components/line-switcher";
import { StableText } from "@/components/stable-text";
import { dictVariants, getDict } from "@/lib/i18n";
import { storeLines } from "@/lib/store-lines";
import type { Store } from "@/lib/tenant";

export async function PlatformHero({
  store,
  locale,
  base,
}: {
  store: Store;
  locale: Parameters<typeof getDict>[0];
  base: string;
}) {
  const d = getDict(locale);

  return (
    <>
      {/* THE STORES experience — compact mobile layout. */}
      <div className="-mt-2 mb-6 flex flex-col justify-between gap-[clamp(8px,2dvh,18px)] [@media(min-height:801px)]:pt-6 [@media(min-width:400px)_and_(min-height:850px)]:pt-5 [@media(min-width:400px)_and_(min-height:850px)]:justify-between [@media(min-width:400px)_and_(min-height:850px)]:gap-4 [@media(min-height:801px)]:pb-7 [@media(min-height:801px)]:min-h-[calc(100dvh-var(--header-h,108px)-80px-env(safe-area-inset-bottom)-16px)] [@media(min-height:701px)_and_(max-height:800px)]:justify-center [@media(max-height:700px)]:justify-start [@media(max-height:700px)]:gap-1 min-h-[calc(100dvh-var(--header-h,108px)-56px-env(safe-area-inset-bottom)-16px)] sm:-mt-4 md:hidden">
        <div className="mb-2 [@media(min-width:400px)_and_(min-height:850px)]:mb-0">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-600">
            {d.heroEyebrow}
          </p>
          <p className="whitespace-pre-line font-display text-[clamp(23px,4.4dvh,36px)] [@media(min-height:801px)]:text-[40px] [@media(min-width:400px)_and_(min-height:850px)]:text-[46px] [@media(max-height:700px)]:text-[23px] font-bold leading-[1.08] tracking-tight text-neutral-950">
            <StableText
              text={d.heroTitle}
              variants={dictVariants("heroTitle", store.locales)}
              block
            />
          </p>
          <p className="mt-1.5 max-w-[350px] text-[clamp(13px,1.8dvh,16px)] leading-5 text-neutral-600">
            <StableText
              text={d.heroDescription}
              variants={dictVariants("heroDescription", store.locales)}
              block
            />
          </p>
        </div>

        <div className="mb-2 [@media(min-width:400px)_and_(min-height:850px)]:mb-0">
          <Suspense>
            <LineSwitcher
              tabs={(await storeLines(store.id)).map((id) => ({
                id,
                label: {
                  NEW: d.lineNew,
                  OUTLET: d.lineOutlet,
                  PRELOVED: d.lineSecondStory,
                }[id],
              }))}
              home={`${base}/${locale}`}
              label={d.lines}
              afterBanner
            />
          </Suspense>
        </div>

        <div className="relative aspect-[12/7] w-full shrink-0 [@media(min-height:680px)_and_(max-height:700px)]:mt-8 overflow-hidden rounded-lg bg-[#e8d5cb]">
          <Image
            src="/images/hero/virtual-styling-mobile-wide.webp"
            alt="Digital fashion mannequin wearing a black jacket, cream sweater, jeans and sneakers"
            fill
            priority
            sizes="(max-width: 767px) calc(100vw - 32px), 1px"
            className="object-contain object-center"
          />
        </div>
      </div>

      {/* Adaptive tablet and desktop first screen. */}
      <div className="hidden md:flex md:flex-col md:gap-6 xl:gap-0 xl:justify-evenly xl:min-h-[calc(100dvh-var(--header-h,108px)-2rem)]">
        {/* THE STORES experience — desktop layout unchanged. */}
        <div className="relative hidden aspect-[2/1] w-full shrink-0 overflow-hidden rounded-lg bg-[#e8d5cb] md:block xl:mb-12 xl:aspect-[11/5]">
          <Image
            src="/images/hero/virtual-styling.png"
            alt="Digital fashion mannequin wearing a black jacket, cream sweater, jeans and sneakers"
            fill
            priority
            sizes="(max-width: 768px) 100vw, 1200px"
            className="object-cover object-[center_40%]"
          />
          <div className="absolute inset-0 hidden items-center md:flex">
            <div className="w-[42%] pl-8 lg:pl-12">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-neutral-700">
                {d.heroEyebrow}
              </p>
              <p className="whitespace-pre-line font-display text-4xl font-bold leading-[1.08] tracking-tight text-neutral-950 lg:text-[44px] xl:text-[52px]">
                {d.heroTitle}
              </p>
              <p className="mt-5 max-w-[350px] text-sm leading-6 text-neutral-700 lg:text-base">
                {d.heroDescription}
              </p>

              <div className="mt-6 hidden xl:block">
                <Suspense>
                  <LineSwitcher
                    tabs={(await storeLines(store.id)).map((id) => ({
                      id,
                      label: {
                        NEW: d.lineNew,
                        OUTLET: d.lineOutlet,
                        PRELOVED: d.lineSecondStory,
                      }[id],
                    }))}
                    home={`${base}/${locale}`}
                    label={d.lines}
                    afterBanner
                  />
                </Suspense>
              </div>
            </div>
          </div>
        </div>


        <div className="mb-6 hidden md:block xl:hidden">
          <Suspense>
            <LineSwitcher
              tabs={(await storeLines(store.id)).map((id) => ({
                id,
                label: {
                  NEW: d.lineNew,
                  OUTLET: d.lineOutlet,
                  PRELOVED: d.lineSecondStory,
                }[id],
              }))}
              home={`${base}/${locale}`}
              label={d.lines}
              afterBanner
            />
          </Suspense>
        </div>
      </div>

    </>
  );
}
