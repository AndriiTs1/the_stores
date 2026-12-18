"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useAccountController } from "@/components/account-controller";
import { CustomerBottomBar } from "@/components/bottom-bar";
import { goHome } from "@/components/home-link";
import { useLineHref } from "@/components/line-switcher";
import { usePlatformWishlistCount } from "@/components/wishlist";
import { activeTab, storePath, tabHref, type Tab } from "@/lib/storefront-tabs";


/**
 * The storefront's phone bar: one item per tab (lib/storefront-tabs), the current tab red; "Sell" in the middle.
 * Account opens the side panel with `accountPanel` instead of going to /account.
 */
export function StorefrontBottomBar({
  base,
  locale,
  labels,
  scope = "storefront",
}: {
  scope?: "storefront" | "platform";
  base: string;
  locale: string;
  labels: {
    start: string;
    categories: string;
    sell: string;
    sellLabel: string;
    wishlist: string;
    wishlistLabel: string;
    account: string;
    close: string;
  };
}) {
  const {
    open: panelOpen,
    id: panelId,
    openFrom,
  } = useAccountController();
  const accountButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const platform = scope === "platform";
  const root = `/${locale}`;
  const path = storePath(pathname, base);
  const current =
    platform && path.startsWith(`${root}/outlet/categories`)
      ? "categories"
      : activeTab(path, locale);

  const saved = usePlatformWishlistCount();
  const keepLine = useLineHref();

  function destination(id: Tab) {
    if (id === "wishlist" && (platform || base.startsWith("/s/"))) {
      return `${root}/wishlist`;
    }

    if (platform) {
      return id === "categories"
        ? `${root}/outlet/categories`
        : tabHref(id, "", locale);
    }

    const href = tabHref(id, base, locale);
    return id === "start" || id === "categories"
      ? keepLine(href)
      : href;
  }

  const item = (id: Tab, label: string) => ({
    label,
    href: destination(id),
    active: current === id,
  });

  return (
    <CustomerBottomBar
      start={{
        ...item("start", labels.start),
        onClick: (e) => goHome(e, destination("start")),
      }}
      categories={item("categories", labels.categories)}
      sell={{
        ...item("sell", labels.sell),
        ariaLabel: labels.sellLabel,
      }}
      wishlist={{
        ...item("wishlist", labels.wishlist),

        badge: saved,
        ariaLabel: saved
          ? labels.wishlistLabel.replace("{n}", String(saved))
          : undefined,
      }}
      account={{
        ...item("account", labels.account),
        href: undefined,
        dialog: {
          onOpen: () => {
            if (accountButton.current) {
              openFrom(accountButton.current);
            }
          },
          open: panelOpen,
          controls: panelId,
          ref: accountButton,
        },
      }}
    />
  );
}
