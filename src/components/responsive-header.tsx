"use client";

import { usePathname } from "next/navigation";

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

  return order.map((key) => (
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
  ));
}
