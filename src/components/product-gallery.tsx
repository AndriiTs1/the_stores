"use client";

import { useState } from "react";
import { ProductImage } from "@/components/product-image";
import { ProductImageViewer } from "@/components/product-image-viewer";

const translations = {
  de: { gallery: "Produktbilder", photo: "Bild" },
  fr: { gallery: "Photos du produit", photo: "Photo" },
  it: { gallery: "Foto del prodotto", photo: "Foto" },
  en: { gallery: "Product images", photo: "Image" },
} as const;

type Props = {
  images: string[];
  title: string;
  locale: string;
};

export function ProductGallery({
  images,
  title,
  locale,
}: Props) {
  const photos = images.filter((src) => src.trim().length > 0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);

  const index = Math.min(
    selectedIndex,
    Math.max(0, photos.length - 1),
  );

  const labels =
    translations[locale as keyof typeof translations] ??
    translations.en;

  const hasMultiple = photos.length > 1;

  const openLabels = {
    de: "Bild vergrößern",
    fr: "Agrandir la photo",
    it: "Ingrandisci la foto",
    en: "Enlarge image",
  } as const;

  const openLabel =
    openLabels[locale as keyof typeof openLabels] ??
    openLabels.en;

  const imageLabel = (position: number) =>
    `${title} — ${labels.photo} ${position + 1}/${photos.length}`;

  return (
    <section
      aria-label={labels.gallery}
      className={`grid w-full min-w-0 gap-3 md:ml-auto ${
        hasMultiple
          ? "md:grid-cols-[80px_minmax(0,1fr)] md:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75+92px)] lg:grid-cols-[112px_minmax(0,1fr)] lg:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75+124px)] xl:grid-cols-[144px_minmax(0,1fr)] xl:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75+156px)] 2xl:grid-cols-[160px_minmax(0,1fr)] 2xl:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75+172px)]"
          : "md:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75)]"
      }`}
    >
      <div
        className={`min-w-0 ${
          hasMultiple ? "md:col-start-2 md:row-start-1" : ""
        }`}
      >
        <div className="w-full md:ml-auto md:max-w-[calc(clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)*0.75)]">
          {photos.length > 0 ? (
            <button
              type="button"
              aria-label={`${openLabel}: ${imageLabel(index)}`}
              aria-haspopup="dialog"
              onClick={() => setViewerOpen(true)}
              className="block w-full cursor-zoom-in rounded-lg"
            >
              <ProductImage
                src={photos[index]}
                title={imageLabel(index)}
                sizes="(min-width: 1280px) 480px, (min-width: 768px) 50vw, 100vw"
                eager
                className="[&_img]:object-contain"
              />
            </button>
          ) : (
            <ProductImage
              title={title}
              sizes="(min-width: 1280px) 480px, 100vw"
            />
          )}
        </div>
      </div>

      {hasMultiple && (
        <div
          className="flex min-w-0 gap-2 overflow-x-auto p-1 md:col-start-1 md:row-start-1 md:max-h-[clamp(240px,calc(100svh-var(--header-h,108px)-88px),640px)] md:flex-col md:overflow-x-hidden md:overflow-y-auto"
          aria-label={labels.gallery}
        >
          {photos.map((src, position) => (
            <button
              key={`${position}-${src}`}
              type="button"
              aria-label={imageLabel(position)}
              aria-pressed={index === position}
              onClick={(event) => {
                setSelectedIndex(position);
                if (event.detail > 0) {
                  event.currentTarget.blur();
                }
              }}
              className={`w-24 shrink-0 rounded-lg border-2 p-0.5 transition-colors focus-visible:outline-offset-[-4px] md:w-full ${
                index === position
                  ? "border-accent"
                  : "border-transparent hover:border-line"
              }`}
            >
              <ProductImage
                src={src}
                title=""
                eager={position < 3 || position === index}
                sizes="(min-width: 1536px) 160px, (min-width: 1280px) 144px, (min-width: 1024px) 112px, (min-width: 768px) 80px, 96px"
                className="[&_img]:object-contain"
              />
            </button>
          ))}
        </div>
      )}
      {viewerOpen && photos.length > 0 && (
        <ProductImageViewer
          images={photos}
          title={title}
          locale={locale}
          index={index}
          onIndexChange={setSelectedIndex}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </section>
  );
}
