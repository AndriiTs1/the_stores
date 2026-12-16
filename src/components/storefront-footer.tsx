"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export function StorefrontFooter({
  base,
  locale,
  children,
  accountLegalLinks,
}: {
  base: string;
  locale: string;
  children: ReactNode;
  accountLegalLinks: ReactNode;
}) {
  const pathname = usePathname();

  const accountPath = `${base}/${locale}/account`;
  const isAccount =
    pathname === accountPath ||
    pathname === `${accountPath}/`;

  return (
    <footer className="border-t border-line">
      {isAccount && (
        <nav
          aria-label="Legal"
          className="container-page flex flex-wrap items-center justify-center gap-x-2 py-4 text-xs text-muted"
        >
          {accountLegalLinks}
        </nav>
      )}
      <div className={isAccount ? "md:hidden [&>div:first-child]:hidden" : ""}>
        {children}
      </div>
    </footer>
  );
}
