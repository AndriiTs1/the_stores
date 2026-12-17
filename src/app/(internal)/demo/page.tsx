import type { Metadata } from "next";
import Link from "next/link";
import { hasDemoAccess, hasDemoSession } from "@/lib/demo-access";
import { enterDemoMode, exitDemoMode } from "./actions";

export const metadata: Metadata = { title: "Demo", robots: { index: false, follow: false } };

const errors: Record<string, string> = {
  code: "Der Zugangscode ist nicht gültig.",
  wait: "Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.",
  off: "Der Demo-Modus ist auf dieser Umgebung nicht eingerichtet.",
};

/** Demo pages of the design preview (lib/demo-mode.ts), in German like the default store. */
const pages = [
  { href: "/de/outlet", label: "Outlet – Shops (12 Karten)" },
  { href: "/s/avenue/de", label: "AVENUE – Demo-Shop" },
  { href: "/s/demo/de", label: "THE STORES – Shop" },
  { href: "/s/demo/de/account?mode=register", label: "Konto – Registrierung (Vorschau)" },
  { href: "/s/demo/de/account", label: "Konto – Anmelden" },
];

export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  const active = await hasDemoAccess();
  const session = await hasDemoSession();
  const { e } = await searchParams;
  const error = typeof e === "string" ? errors[e] : undefined;

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
      <h1 className="font-display text-2xl font-bold tracking-tight">THE STORES · Demo</h1>

      {active ? (
        <>
          <p className="mt-3 text-sm text-muted">
            {session ? "Demo-Modus aktiv." : "Entwicklungsphase: die Vorschau ist ohne Code geöffnet."} Vorschau ohne
            Registrierung, Zahlungen oder Bestellungen.
          </p>
          <ul className="mt-6 space-y-2">
            {pages.map((page) => (
              <li key={page.href}>
                <Link href={page.href} className="flex min-h-11 items-center rounded-lg border border-line bg-background px-4 text-sm font-medium">
                  {page.label}
                </Link>
              </li>
            ))}
          </ul>
          {session && <form action={exitDemoMode} className="mt-8">
            <button type="submit" className="btn-ghost min-h-11 w-full rounded-lg border border-line text-sm">
              Demo-Modus beenden
            </button>
          </form>}
        </>
      ) : (
        <form action={enterDemoMode} className="mt-6 space-y-4">
          <label className="block text-sm font-medium" htmlFor="demo-code">Zugangscode</label>
          <input
            id="demo-code"
            name="code"
            type="password"
            required
            maxLength={100}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="input w-full"
          />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" className="btn-accent min-h-11 w-full rounded-lg text-sm font-semibold">
            Demo öffnen
          </button>
        </form>
      )}
    </main>
  );
}
