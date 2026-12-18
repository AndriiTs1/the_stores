/**
 * Ties a rendered page to the server session it was rendered with (Stage 3.8b), so the page guard can tell
 * "still the same session" from "another customer signed in meanwhile" without the browser learning anything
 * about the session.
 *
 * binding = salt "." HMAC(key, salt ":" sessionId), key = HMAC(auth secret, LABEL). The salt is random per render:
 * the value is opaque, differs on every page and cannot be linked to a session, customer or token without the
 * server secret. It proves nothing: authorization stays with the session cookie; the server only answers whether
 * the binding a page holds belongs to the session of the current request.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const LABEL = "the-stores/account-view-binding/v1";
const SALT = /^[A-Za-z0-9_-]{22}$/;
const MAC = /^[A-Za-z0-9_-]{43}$/;

const mac = (secret: string, salt: string, sessionId: string) =>
  createHmac("sha256", createHmac("sha256", secret).update(LABEL).digest())
    .update(`${salt}:${sessionId}`)
    .digest("base64url");

export function createViewBinding(secret: string, sessionId: string, salt = randomBytes(16).toString("base64url")) {
  return `${salt}.${mac(secret, salt, sessionId)}`;
}

/** Whether `binding` was made for `sessionId`. Anything malformed, or no session, is false. */
export function matchesViewBinding(secret: string, sessionId: string | null, binding: unknown): boolean {
  if (!sessionId || typeof binding !== "string") return false;
  const [salt, given, ...rest] = binding.split(".");
  if (rest.length || !SALT.test(salt ?? "") || !MAC.test(given ?? "")) return false;
  return timingSafeEqual(Buffer.from(mac(secret, salt, sessionId)), Buffer.from(given));
}
