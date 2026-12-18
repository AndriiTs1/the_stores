"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { WishlistStoreCards } from "@/app/api/wishlist/route";
import { readPlatformWishlist, wishlistQuery, type StoreWishlist } from "@/lib/platform-wishlist";
import { WISHLIST_CHANGE } from "@/lib/wishlist";

/**
 * The shared wishlist in this browser (ADR-INDEX-022): every store's list on this host, read from localStorage.
 * localStorage belongs to one host: stores on their own (sub)domain keep their own lists.
 */
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(WISHLIST_CHANGE, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(WISHLIST_CHANGE, callback);
  };
}

const EMPTY: StoreWishlist[] = [];
let cachedSnapshot = "[]";
let cachedGroups = EMPTY;

function snapshot(): StoreWishlist[] {
  try {
    const groups = readPlatformWishlist(window.localStorage);
    const json = JSON.stringify(groups);
    if (json !== cachedSnapshot) {
      cachedSnapshot = json;
      cachedGroups = groups;
    }
    return cachedGroups;
  } catch {
    return EMPTY;
  }
}

/** Saved lists of every store on this host; null until read in the browser (the server can't know them). */
export function usePlatformWishlist(): StoreWishlist[] | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

type Lookup = { query: string; groups: WishlistStoreCards[] };

/** Answers shared by every hook on the page (the bar's counter, the header link, the wishlist page). */
const answers = new Map<string, Promise<WishlistStoreCards[]>>();

function lookup(query: string): Promise<WishlistStoreCards[]> {
  let answer = answers.get(query);
  if (!answer) {
    answer = fetch(`/api/wishlist?${query}`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("WISHLIST_LOOKUP_FAILED");
      return ((await response.json()) as { groups: WishlistStoreCards[] }).groups;
    });
    answers.set(query, answer);
    answer.catch(() => answers.delete(query)); // a failure is not remembered: the next try asks again
  }
  return answer;
}

/**
 * The cards of the saved products the server confirms (api/wishlist: readable stores, active products), filtered by
 * the current lists (a removal shows at once). `failed` with a `retry`; `loading` until the first answer.
 */
export function useWishlistCards(groups: StoreWishlist[] | null, locale: string) {
  const query = groups && groups.length > 0 ? wishlistQuery(groups, locale) : null;
  const [last, setLast] = useState<Lookup | null>(null);
  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!query) return;
    let current = true;
    lookup(query).then(
      (answer) => {
        if (!current) return;
        setLast({ query, groups: answer });
        setFailedQuery(null);
      },
      () => current && setFailedQuery(query),
    );
    return () => {
      current = false;
    };
  }, [query, attempt]);

  const saved = new Map((groups ?? []).map((g) => [g.storeSlug, new Set(g.ids)]));
  const confirmed = (last?.groups ?? [])
    .map((group) => ({ ...group, cards: group.cards.filter((card) => saved.get(group.storeSlug)?.has(card.id)) }))
    .filter((group) => group.cards.length > 0);

  const status: "loading" | "failed" | "ready" =
    groups === null ? "loading"
      : query === null ? "ready"
        : failedQuery === query && last?.query !== query ? "failed"
          : last ? "ready" : "loading";

  return {
    status,
    groups: query === null ? [] : confirmed,
    retry: () => {
      setFailedQuery(null);
      setAttempt((n) => n + 1);
    },
  };
}

/** How many saved products the shared wishlist shows (the same lookup and policy as the wishlist page). */
export function useWishlistCount(locale: string): number {
  const { groups } = useWishlistCards(usePlatformWishlist(), locale);
  return groups.reduce((total, group) => total + group.cards.length, 0);
}
