"use client";

import Image from "next/image";
import { useEffect, useId, useRef } from "react";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";

const translations = {
  de: {
    close: "Schließen",
    previous: "Vorheriges Bild",
    next: "Nächstes Bild",
    photo: "Bild",
    gallery: "Produktbilder",
  },
  fr: {
    close: "Fermer",
    previous: "Photo précédente",
    next: "Photo suivante",
    photo: "Photo",
    gallery: "Photos du produit",
  },
  it: {
    close: "Chiudi",
    previous: "Foto precedente",
    next: "Foto successiva",
    photo: "Foto",
    gallery: "Foto del prodotto",
  },
  en: {
    close: "Close",
    previous: "Previous image",
    next: "Next image",
    photo: "Image",
    gallery: "Product images",
  },
} as const;

type Props = {
  images: string[];
  title: string;
  locale: string;
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
};

export function ProductImageViewer({
  images,
  title,
  locale,
  index,
  onIndexChange,
  onClose,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const thumbnailStrip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = thumbnailStrip.current;
    const selected = strip?.querySelector<HTMLButtonElement>(
      '[aria-pressed="true"]'
    );

    if (!strip || !selected) return;

    const stripRect = strip.getBoundingClientRect();
    const selectedRect = selected.getBoundingClientRect();

    if (window.matchMedia("(min-width: 768px)").matches) {
      if (selectedRect.top < stripRect.top) {
        strip.scrollTop += selectedRect.top - stripRect.top - 4;
      } else if (selectedRect.bottom > stripRect.bottom) {
        strip.scrollTop += selectedRect.bottom - stripRect.bottom + 4;
      }
    } else {
      if (selectedRect.left < stripRect.left) {
        strip.scrollLeft += selectedRect.left - stripRect.left - 4;
      } else if (selectedRect.right > stripRect.right) {
        strip.scrollLeft += selectedRect.right - stripRect.right + 4;
      }
    }
  }, [index]);

  const labels =
    translations[locale as keyof typeof translations] ??
    translations.en;

  const hasMultiple = images.length > 1;

  const previous = () =>
    onIndexChange(
      (index - 1 + images.length) % images.length
    );

  const next = () =>
    onIndexChange((index + 1) % images.length);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;

    const root = document.documentElement;
    const overflow = root.style.overflow;
    const previousFocus = document.activeElement;

    element.showModal();
    root.style.overflow = "hidden";
    const visibleClose = window.matchMedia("(min-width: 768px)").matches
      ? closeButton.current
      : element.querySelector<HTMLButtonElement>(
          'button[data-mobile-close]'
        );

    visibleClose?.focus({ preventScroll: true });

    return () => {
      if (element.open) element.close();
      root.style.overflow = overflow;

      if (previousFocus instanceof HTMLElement &&
          previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (!hasMultiple) return;

        if (event.key === "ArrowLeft") {
          event.preventDefault();
          previous();
        }

        if (event.key === "ArrowRight") {
          event.preventDefault();
          next();
        }
      }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-background p-0 text-foreground outline-none"
    >
      <div className="relative flex h-full min-h-0 flex-col">
        <h2 id={titleId} className="sr-only">
          {title}
        </h2>

        <button
          ref={closeButton}
          type="button"
          aria-label={labels.close}
          onClick={onClose}
          className="absolute right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-20 hidden size-11 items-center md:flex justify-center rounded-full bg-background hover:bg-surface sm:right-6"
        >
          <X size={26} aria-hidden />
        </button>

        <div className="relative mx-auto flex w-full max-w-[1100px] min-h-0 flex-1 items-center justify-center bg-background px-3 pb-3 pt-[max(12px,env(safe-area-inset-top))] sm:px-4 sm:pb-4 md:px-24 lg:px-28">
          <div className="relative h-full min-h-0 w-full">
            {images[index] && (
              <Image
                src={images[index]}
                alt={`${title} — ${labels.photo} ${index + 1}`}
                fill
                sizes="100vw"
                loading="eager"
                draggable={false}
                className="select-none rounded-md object-contain"
              />
            )}
          </div>


        </div>

        {hasMultiple && (
          <div className="hidden shrink-0 border-t border-line bg-background px-3 py-2 sm:px-6 md:absolute md:bottom-10 md:left-3 md:top-3 md:z-10 md:flex md:min-h-0 md:w-20 md:border-0 md:p-0 lg:left-6 lg:w-24">
            <div
              ref={thumbnailStrip}
              role="group"
              aria-label={labels.gallery}
              className="mx-auto flex w-fit max-w-full gap-2 overflow-x-auto p-1 md:mx-0 md:h-full md:w-full md:min-h-0 md:flex-col md:overflow-x-hidden md:overflow-y-auto"
            >
              {images.map((src, position) => (
                <button
                  key={`${position}-${src}`}
                  type="button"
                  aria-label={`${title} — ${labels.photo} ${position + 1}/${images.length}`}
                  aria-pressed={position === index}
                  onClick={() => onIndexChange(position)}
                  className={`relative h-16 w-12 shrink-0 select-none overflow-hidden rounded-md border-2 bg-surface transition-colors focus-visible:outline-offset-[-4px] sm:h-20 sm:w-[60px] md:h-auto md:w-full md:aspect-[3/4] ${
                    position === index
                      ? "border-accent"
                      : "border-transparent hover:border-line"
                  }`}
                >
                  <Image
                    src={src}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 96px, (min-width: 768px) 80px, 60px"
                    draggable={false}
                    className="pointer-events-none select-none object-contain"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-background px-4 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] md:justify-center md:border-0 md:pt-1">
          <span
            aria-live="polite"
            className="text-sm tabular-nums text-meta md:text-xs"
          >
            {index + 1} / {images.length}
          </span>

          <div className="flex items-center gap-2 md:hidden">
            {hasMultiple && (
              <>
                <button
                  type="button"
                  aria-label={labels.previous}
                  onClick={previous}
                  className="flex size-11 items-center justify-center rounded-full hover:bg-surface"
                >
                  <CaretLeft size={24} aria-hidden />
                </button>

                <button
                  type="button"
                  aria-label={labels.next}
                  onClick={next}
                  className="flex size-11 items-center justify-center rounded-full hover:bg-surface"
                >
                  <CaretRight size={24} aria-hidden />
                </button>
              </>
            )}

            <button
              data-mobile-close
              type="button"
              aria-label={labels.close}
              onClick={onClose}
              className="flex size-11 items-center justify-center rounded-full hover:bg-surface"
            >
              <X size={26} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
