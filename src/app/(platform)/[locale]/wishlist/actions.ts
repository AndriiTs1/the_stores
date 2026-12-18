"use server";

import { db } from "@/lib/db";
import { hasDemoAccess } from "@/lib/demo-access";
import { isLocale } from "@/lib/i18n";

export async function wishlistPreviewStores(
  rawLocale: string,
) {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL_ENV ||
    !isLocale(rawLocale) ||
    !(await hasDemoAccess())
  ) return [];

  const stores = await db.store.findMany({
    where: {
      slug: { in: ["demo", "avenue"] },
      kind: "DEMO",
    },
    select: {
      slug: true,
      name: true,
      currency: true,
      locales: true,
    },
  });

  return stores.filter(
    (store) => store.locales.includes(rawLocale),
  );
}
