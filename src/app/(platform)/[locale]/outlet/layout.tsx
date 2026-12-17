import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isLocale } from "@/lib/i18n";
import { DemoModeBar } from "@/components/demo-mode-bar";
import { OutletNavigation } from "@/components/outlet-navigation";

export default async function OutletLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!isLocale(locale)) notFound();

  return (
    <>
      <DemoModeBar locale={locale} />
      <main className="container-page flex-1 py-5 md:py-6">
        <div className="pb-1">
          <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
            Outlet
          </h1>

        </div>

        <div className="mt-3 md:mt-4">
          <OutletNavigation locale={locale} />
        </div>

        <div className="mt-5 md:mt-6">
          {children}
        </div>
      </main>
    </>
  );
}
