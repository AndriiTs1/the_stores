"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export function StorefrontMain({
  id,
  base,
  locale,
  children,
}: {
  id: string;
  base: string;
  locale: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const accountPath = `${base}/${locale}/account`;

  const isAccount =
    pathname === accountPath ||
    pathname === `${accountPath}/`;

  return (
    <main
      id={id}
      tabIndex={-1}
      className={
        isAccount
          ? "mx-auto flex w-full flex-1 flex-col px-4 pt-6 pb-8 sm:px-6 sm:pt-8 md:p-0"
          : "container-page flex-1 pt-6 pb-8 sm:pt-8 md:pb-12"
      }
    >
      {children}
    </main>
  );
}
