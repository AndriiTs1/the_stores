"use client";

import { usePathname } from "next/navigation";
import { HeaderHeight } from "@/components/header-height";

import {
  useSyncExternalStore,
  type ReactNode,
} from "react";

const QUERY = "(width < 80rem)";

function subscribe(callback: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);

  return () => {
    media.removeEventListener("change", callback);
  };
}

function getSnapshot() {
  return window.matchMedia(QUERY).matches;
}

function getServerSnapshot() {
  return false;
}

type Props = {
  demo: boolean;
  logo: ReactNode;
  actions: ReactNode;
  search: ReactNode;
  navigation: ReactNode;
};

export function ResponsiveHeader({
  demo,
  logo,
  actions,
  search,
  navigation,
}: Props) {
  const pathname = usePathname();
  const isAccountPage = pathname.replace(/\/$/, "").endsWith("/account");

  const compact = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const slots = { logo, actions, search, navigation };

  const order: (keyof typeof slots)[] = demo && compact
    ? ["logo", "actions", "search", "navigation"]
    : ["logo", "navigation", "search", "actions"];

  return (
    <>
      <header className="sticky top-0 z-40 bg-background shadow-[inset_0_-1px_0_var(--line)]">
        <div
          className="container-page flex flex-wrap items-center gap-x-3 gap-y-2 py-2 md:grid md:grid-cols-2 xl:flex xl:h-[72px] xl:flex-nowrap xl:gap-x-6 xl:py-0"
          data-tablet-header={demo ? "true" : undefined}
        >
          {order.map((key) => (
    <div
      key={key}
      data-header-slot={key}
      className={
        key === "search" && isAccountPage
          ? "hidden md:contents"
          : "contents"
      }
    >
      {slots[key]}
    </div>
          ))}
        </div>
      </header>
      <HeaderHeight />
    </>
  );
}
