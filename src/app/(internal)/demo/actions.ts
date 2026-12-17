"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  createDemoToken,
  demoAttemptBlocked,
  demoClientAddress,
  demoCodeMatches,
  DEMO_SESSION_SECONDS,
  recordDemoFailure,
} from "@/lib/demo-access";
import { DEMO_COOKIE } from "@/lib/demo-mode";

/** Opens a demo session for the right access code. The code never appears in a URL, log or response. */
export async function enterDemoMode(formData: FormData) {
  const code = String(formData.get("code") ?? "").slice(0, 100);
  const address = await demoClientAddress();

  if (demoAttemptBlocked(address)) redirect("/demo?e=wait");

  const token = createDemoToken(process.env, Math.floor(Date.now() / 1000));
  if (!token) redirect("/demo?e=off");

  if (!demoCodeMatches(process.env, code)) {
    recordDemoFailure(address);
    await new Promise((resolve) => setTimeout(resolve, 800));
    redirect("/demo?e=code");
  }

  (await cookies()).set(DEMO_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DEMO_SESSION_SECONDS,
  });
  redirect("/demo");
}

export async function exitDemoMode() {
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/demo");
}
