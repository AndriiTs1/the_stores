import "server-only";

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
