import "server-only";

import { hasDemoAccess } from "@/lib/demo-access";

/**
 * Decision D4: registration UI preview is available only
 * in local development, never on hosted environments.
 * This does not enable customer registration.
 */
export function isRegistrationPreviewAvailable(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL &&
    !process.env.VERCEL_ENV
  );
}

/**
 * The preview in local development or in a signed demo session (lib/demo-mode.ts).
 * Visual only: sign-up stays disabled on the server (auth.ts disableSignUp).
 */
export async function isRegistrationPreviewVisible(): Promise<boolean> {
  return isRegistrationPreviewAvailable() || (await hasDemoAccess());
}
