import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { DEMO_COOKIE, PUBLIC_DESIGN_PREVIEW } from "./demo-mode";

type Env = Record<string, string | undefined>;

/** A demo session lasts a week; changing DEMO_ACCESS_CODE ends every session at once. */
export const DEMO_SESSION_SECONDS = 7 * 24 * 60 * 60;

/** Codes are typed on phones: case, spaces and dashes don't matter. */
export function normalizeDemoCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Demo mode exists only with a long access code and the app secret that signs its sessions. */
function demoKey(env: Env): Buffer | null {
  const code = normalizeDemoCode(env.DEMO_ACCESS_CODE ?? "");
  const secret = env.BETTER_AUTH_SECRET ?? "";
  if (code.length < 16 || secret.length < 32) return null;
  // Bound to the code: a new code invalidates every session signed with the old one.
  return createHmac("sha256", secret).update(`demo-access:${code}`).digest();
}

export function demoCodeMatches(env: Env, input: string): boolean {
  if (!demoKey(env)) return false;
  const digest = (value: string) => createHash("sha256").update(normalizeDemoCode(value)).digest();
  return timingSafeEqual(digest(input), digest(env.DEMO_ACCESS_CODE ?? ""));
}

const sign = (key: Buffer, payload: string) => createHmac("sha256", key).update(payload).digest("base64url");

export function createDemoToken(env: Env, nowSeconds: number): string | null {
  const key = demoKey(env);
  if (!key) return null;
  const payload = `v1.${nowSeconds + DEMO_SESSION_SECONDS}`;
  return `${payload}.${sign(key, payload)}`;
}

export function verifyDemoToken(env: Env, token: string | undefined, nowSeconds: number): boolean {
  const key = demoKey(env);
  if (!key || !token) return false;
  const match = /^(v1\.(\d{1,12}))\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || Number(match[2]) <= nowSeconds) return false;
  const expected = Buffer.from(sign(key, match[1]));
  const given = Buffer.from(match[3]);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** A signed demo session of this browser (entered with the access code on /demo). */
export async function hasDemoSession(): Promise<boolean> {
  const token = (await cookies()).get(DEMO_COOKIE)?.value;
  return verifyDemoToken(process.env, token, Math.floor(Date.now() / 1000));
}

/** The server-side check behind every demo preview: open during development (demo-mode.ts), else a demo session. */
export async function hasDemoAccess(): Promise<boolean> {
  return PUBLIC_DESIGN_PREVIEW || (await hasDemoSession());
}

/**
 * Brute-force brake for the code form, per server instance: 5 wrong codes per address in 15 minutes, 30 in total.
 * The code itself has about 100 bits of entropy, so guessing is out of reach even without the brake.
 */
const WINDOW_MS = 15 * 60 * 1000;
const PER_ADDRESS = 5;
const PER_INSTANCE = 30;
const failures = new Map<string, number[]>();

export async function demoClientAddress(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

function recent(key: string, now: number): number[] {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) failures.set(key, list);
  else failures.delete(key);
  return list;
}

export function demoAttemptBlocked(address: string, now = Date.now()): boolean {
  return recent(address, now).length >= PER_ADDRESS || recent("*", now).length >= PER_INSTANCE;
}

export function recordDemoFailure(address: string, now = Date.now()): void {
  for (const key of [address, "*"]) failures.set(key, [...recent(key, now), now]);
}

export function resetDemoFailures(): void {
  failures.clear();
}
