/**
 * Local production preview of the AUTH branch (Stage 3.8d): the production build (`next build`) served over HTTPS
 * at https://localhost:3200, bound to 127.0.0.1 only, against the customer-auth test database. Never used by a
 * deployment (Vercel runs `next build` / its own runtime; nothing references this file).
 *
 *   npm run with-customer-auth-env -- env NODE_ENV=production THE_STORES_LOCAL_PRODUCTION_PREVIEW=1 \
 *     BETTER_AUTH_URL=https://localhost:3200 ROOT_DOMAIN=localhost:3200 STRIPE_SECRET_KEY= RESEND_API_KEY= \
 *     THE_STORES_PREVIEW_TLS_KEY=<key.pem> THE_STORES_PREVIEW_TLS_CERT=<cert.pem> \
 *     npx tsx scripts/customer-auth-preview-server.mts
 *
 * Refuses to start unless the environment passes the same check that lets auth trust the origin
 * (localPreviewRefusal in src/lib/auth-origins.ts) and the certificate is a short-lived localhost one kept outside
 * the repository. Requests for another Host are refused; Forwarded / X-Forwarded-* headers are dropped, so the
 * app never derives an origin from them. Prints refusal codes only.
 */
import { X509Certificate } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:https";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { localPreviewRefusal, LOCAL_PREVIEW_ORIGIN } from "../src/lib/auth-origins";

const HOST = "127.0.0.1";
const PORT = 3200;
const EXPECTED_HOST = "localhost:3200";
const MAX_CERT_LIFETIME_MS = 2 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000; // 2 days (+1 h for clock rounding)

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function refuse(code: string): never {
  console.error(code);
  process.exit(1);
}

const env = process.env;
const refusal = localPreviewRefusal(env);
if (refusal) refuse(refusal);
if (env.BETTER_AUTH_URL !== LOCAL_PREVIEW_ORIGIN) refuse("LOCAL_PREVIEW_AUTH_URL_MISMATCH");
if (env.ROOT_DOMAIN !== EXPECTED_HOST) refuse("LOCAL_PREVIEW_ROOT_DOMAIN_MISMATCH");
if (env.STRIPE_SECRET_KEY) refuse("LOCAL_PREVIEW_PAYMENTS_FORBIDDEN");
if (env.RESEND_API_KEY) refuse("LOCAL_PREVIEW_EMAIL_FORBIDDEN");

/** Key and certificate: absolute paths outside the repository; the key readable by its owner only. */
function tlsFile(variable: string, privateKey: boolean): Buffer {
  const path = env[variable];
  if (!path || !isAbsolute(path)) refuse(`${variable}_REQUIRED`);
  const inside = relative(root, path);
  if (!inside.startsWith("..") && !isAbsolute(inside)) refuse(`${variable}_INSIDE_REPOSITORY`);
  try {
    if (privateKey && (statSync(path).mode & 0o077) !== 0) refuse(`${variable}_PERMISSIONS`);
    return readFileSync(path);
  } catch {
    return refuse(`${variable}_UNREADABLE`);
  }
}

const key = tlsFile("THE_STORES_PREVIEW_TLS_KEY", true);
const cert = tlsFile("THE_STORES_PREVIEW_TLS_CERT", false);

try {
  const x509 = new X509Certificate(cert);
  const from = Date.parse(x509.validFrom);
  const to = Date.parse(x509.validTo);
  if (x509.subjectAltName !== "DNS:localhost") refuse("LOCAL_PREVIEW_CERT_NAME_MISMATCH");
  if (!(to - from <= MAX_CERT_LIFETIME_MS) || Date.now() < from || Date.now() > to) {
    refuse("LOCAL_PREVIEW_CERT_LIFETIME_INVALID");
  }
  if (!x509.checkPrivateKey((await import("node:crypto")).createPrivateKey(key))) refuse("LOCAL_PREVIEW_CERT_KEY_MISMATCH");
} catch {
  refuse("LOCAL_PREVIEW_CERT_INVALID");
}

const next = (await import("next")).default;
const app = next({ dev: false, dir: root, hostname: "localhost", port: PORT });
await app.prepare();
const handle = app.getRequestHandler();

const server = createServer({ key, cert }, (req, res) => {
  // Only this origin's Host (also blocks DNS rebinding); never trust proxy headers on a local server.
  if (req.headers.host !== EXPECTED_HOST) {
    res.statusCode = 421;
    res.end();
    return;
  }
  for (const name of Object.keys(req.headers)) {
    if (name === "forwarded" || name.startsWith("x-forwarded-")) delete req.headers[name];
  }
  void handle(req, res);
});

server.listen(PORT, HOST, () => console.log(`LOCAL_PREVIEW_READY ${LOCAL_PREVIEW_ORIGIN} (bound to ${HOST})`));
