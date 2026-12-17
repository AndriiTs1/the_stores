import { NextResponse, type NextRequest } from "next/server";
import { isLocale } from "@/lib/i18n";
import { DEFAULT_STORE_SLUG, rootHosts } from "@/lib/platform";
import {
  DEMO_COOKIE,
  demoStoreRequestAllowed,
  isDemoPreviewPath,
  isDemoStoreSlug,
  PUBLIC_DESIGN_PREVIEW,
} from "@/lib/demo-mode";

/**
 * Multi-tenant routing.
 *
 *  localhost:3000              → default store: /s/<DEFAULT_STORE_SLUG>, which picks the language
 *  localhost:3000/en           → default store in that language: /s/<DEFAULT_STORE_SLUG>/en
 *  localhost:3000/s/demo/de → store "demo" opened by path (handy for previews)
 *  demo.localhost:3000/de   → store "demo" on a subdomain of ROOT_DOMAIN
 *  shop.client-domain.ch/de          → store looked up by custom domain (Domain table)
 *  localhost:3000/platform     → internal list of stores (admin password)
 *  <branch>.vercel.app      → on a Vercel preview, the deployment's own addresses act as ROOT_DOMAIN (rootHosts)
 *
 * Every store request ends up at /s/<site>/..., and x-store-base tells pages
 * which prefix to put in front of their links.
 */
const ROOT_DOMAIN = (process.env.ROOT_DOMAIN ?? "localhost:3000").toLowerCase();
const ROOT_HOSTS = rootHosts();

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const { pathname } = req.nextUrl;

  let site: string | null = null;
  let base = "";
  let rewritePath: string | null = null;

  if (pathname.startsWith("/s/")) {
    site = pathname.split("/")[2] ?? null;
    base = `/s/${site}`;
  } else if (!ROOT_HOSTS.has(host)) {
    site = host.endsWith(`.${ROOT_DOMAIN}`)
      ? host.slice(0, -(ROOT_DOMAIN.length + 1))
      : host.split(":")[0]; // custom domain
    rewritePath = `/s/${encodeURIComponent(site)}${pathname === "/" ? "" : pathname}`;
  }

  // The platform has no home page of its own: / and /<locale> open the default store.
  if (!site) {
    const locale = pathname.split("/")[1] ?? "";
    if (pathname === "/" || (isLocale(locale) && pathname === `/${locale}`)) {
      const url = req.nextUrl.clone();
      url.pathname = `/s/${DEFAULT_STORE_SLUG}${pathname === "/" ? "" : `/${locale}`}`;
      return NextResponse.redirect(url);
    }
  }

  // Demo storefronts (lib/demo-mode.ts) only render pages: writes, checkout steps and the admin never reach them.
  if (site && isDemoStoreSlug(decodeURIComponent(site).toLowerCase())) {
    const rest = rewritePath ? pathname : pathname.slice(base.length);
    if (!demoStoreRequestAllowed(req.method, rest)) return new NextResponse(null, { status: 404 });
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-store-base", base);

  let res: NextResponse;
  if (rewritePath) {
    const url = req.nextUrl.clone();
    url.pathname = rewritePath;
    res = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  } else {
    res = NextResponse.next({ request: { headers: requestHeaders } });
  }
  // A demo session sees previews: keep those pages out of search engines and shared caches.
  if (req.cookies.has(DEMO_COOKIE)) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store");
  } else if (PUBLIC_DESIGN_PREVIEW && isDemoPreviewPath(site && decodeURIComponent(site).toLowerCase(), pathname)) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
