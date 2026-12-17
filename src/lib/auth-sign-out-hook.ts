import { APIError, createAuthMiddleware } from "better-auth/api";

export const SIGN_OUT_UNCONFIRMED = "SIGN_OUT_UNCONFIRMED";

/**
 * Stage 3.8: Better Auth 1.7.27's POST /sign-out logs a failed session delete and still answers 200 with the
 * cookie cleared, so a live session could stay in the database. This before hook runs first (after the router's
 * rate limit and Origin check): it revokes only the session of the signed cookie and confirms it is gone. When that
 * cannot be confirmed it answers 503 before the endpoint runs, so the cookie stays and the customer can retry;
 * the session may or may not have been deleted. A retry finds no session and lets the endpoint clear the cookie.
 */
export const signOutRevocation = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/sign-out") return;

  const token = await ctx.getSignedCookie(
    ctx.context.authCookies.sessionToken.name,
    ctx.context.secret,
  );
  // No cookie or a forged signature: no session of this browser to revoke; the endpoint clears the cookie.
  if (!token) return;

  const sessions = ctx.context.internalAdapter;
  const unconfirmed = () => {
    ctx.context.logger.error("Sign-out: session revocation not confirmed");
    return new APIError("SERVICE_UNAVAILABLE", {
      code: SIGN_OUT_UNCONFIRMED,
      message: "Sign-out could not be confirmed. Please try again.",
    });
  };

  let current: unknown;
  try {
    current = await sessions.findSession(token);
  } catch {
    throw unconfirmed();
  }
  if (!current) return;

  try {
    await sessions.deleteSession(token);
  } catch {
    // A parallel sign-out may have removed it already: the check below decides.
  }

  let remaining: unknown;
  try {
    remaining = await sessions.findSession(token);
  } catch {
    throw unconfirmed();
  }
  if (remaining) throw unconfirmed();
});
