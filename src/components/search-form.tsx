"use client";

import Form from "next/form";
import { useStorefrontNavigation } from "@/components/storefront-navigation";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, type RefObject } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";

type Props = { action: string; labels: { placeholder: string; submit: string }; className?: string };

/**
 * Header search: a GET form to /<locale>/search?q=… (next/form: client-side navigation, works without JS).
 * On the search page it shows the current query.
 */
/**
 * Synchronize the native input with the current URL without
 * replacing the form or discarding input entered before hydration.
 */
function SearchQuerySync({
  inputRef,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = pathname.endsWith("/search")
    ? params.get("q") ?? ""
    : "";

  const previous = useRef<{
    pathname: string;
    query: string;
  } | null>(null);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    const last = previous.current;

    if (!last) {
      // Preserve native input entered before hydration.
      if (input.value === input.defaultValue) {
        input.value = query;
      }
    } else if (
      last.pathname !== pathname ||
      last.query !== query
    ) {
      input.value = query;
    }

    input.defaultValue = query;
    previous.current = { pathname, query };
  }, [inputRef, pathname, query]);

  return null;
}

export function SearchForm({
  action,
  labels,
  className = "",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  const isCheckout = pathname.endsWith("/checkout");
  const { canNavigate } = useStorefrontNavigation();

  return (
    <Form
      action={action}
      onSubmit={(event) => {
        if (!canNavigate()) event.preventDefault();
      }}
      role="search"
      className={`relative ${className} ${isCheckout ? "hidden md:block" : ""}`}
    >
      <Suspense fallback={null}>
        <SearchQuerySync inputRef={inputRef} />
      </Suspense>
      <input
        ref={inputRef}
        type="search"
        name="q"
        aria-label={labels.placeholder}
        placeholder={labels.placeholder}
        maxLength={100}
        enterKeyHint="search"
        className="input text-ellipsis pl-4 pr-11 [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="submit"
        aria-label={labels.submit}
        className="absolute right-1 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-foreground"
      >
        <MagnifyingGlass aria-hidden size={18} weight="bold" />
      </button>
    </Form>
  );
}
