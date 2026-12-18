import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { hasDemoAccess } from "@/lib/demo-access";
import { getProductCards } from "@/lib/catalog";
import { isLocale } from "@/lib/i18n";
import { MAX_ITEMS } from "@/lib/wishlist";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(req: NextRequest) {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL_ENV ||
    !(await hasDemoAccess())
  ) {
    return NextResponse.json(
      { error: "NOT_FOUND" },
      { status: 404, headers },
    );
  }

  const params = req.nextUrl.searchParams;
  const site = params.get("site") ?? "";
  const locale = params.get("locale") ?? "";
  const rawIds = params.getAll("id");

  if (
    !["demo", "avenue"].includes(site) ||
    !isLocale(locale) ||
    rawIds.length > MAX_ITEMS ||
    rawIds.some((id) => id.length === 0 || id.length > 64)
  ) {
    return NextResponse.json(
      { error: "INVALID_REQUEST" },
      { status: 400, headers },
    );
  }

  const store = await db.store.findFirst({
    where: { slug: site, kind: "DEMO" },
    select: { id: true, locales: true },
  });

  if (!store || !store.locales.includes(locale)) {
    return NextResponse.json(
      { error: "NOT_FOUND" },
      { status: 404, headers },
    );
  }

  const ids = [...new Set(rawIds)];

  if (ids.length === 0) {
    return NextResponse.json([], { headers });
  }

  const { cards } = await getProductCards(
    store.id,
    locale,
    { id: { in: ids } },
    ids.length,
  );

  const byId = new Map(cards.map((card) => [card.id, card]));

  return NextResponse.json(
    ids.flatMap((id) => byId.get(id) ?? []),
    { headers },
  );
}
