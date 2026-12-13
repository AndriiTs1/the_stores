import { rootHosts } from "./platform";

type Env = Record<string, string | undefined>;

type PaymentOriginInput = {
  host: string | null;
  base: string;
  storeId: string;
  storeSlug: string;
  ownsDomain: (
    host: string,
    storeId: string,
  ) => Promise<boolean>;
  env?: Env;
};

function reject(): never {
  throw new Error("UNTRUSTED_PAYMENT_ORIGIN");
}

export async function resolvePaymentOrigin({
  host,
  base,
  storeId,
  storeSlug,
  ownsDomain,
  env = process.env,
}: PaymentOriginInput): Promise<string> {
  if (
    !host ||
    host.length > 253 ||
    !/^[a-zA-Z0-9.-]+(?::[0-9]{1,5})?$/.test(host) ||
    !/^[a-z0-9-]+$/.test(storeSlug) ||
    !storeId
  ) reject();

  const normalized = host.toLowerCase();
  const root = (env.ROOT_DOMAIN ?? "localhost:3000")
    .toLowerCase();

  const roots = rootHosts(env);
  const subdomain = `${storeSlug}.${root}`;
  const isRoot = roots.has(normalized);
  const isStoreSubdomain = normalized === subdomain;

  const local =
    normalized === "localhost" ||
    normalized.startsWith("localhost:") ||
    normalized === "127.0.0.1" ||
    normalized.startsWith("127.0.0.1:") ||
    normalized.split(":")[0].endsWith(".localhost");

  const localAllowed =
    env.VERCEL_ENV !== "production" &&
    env.VERCEL_ENV !== "preview" &&
    (env.NODE_ENV === "development" ||
      env.NODE_ENV === "test");

  if (local && !localAllowed) reject();

  if (isRoot) {
    if (base !== `/s/${storeSlug}`) reject();
  } else {
    if (base !== "") reject();

    if (!isStoreSubdomain) {
      if (local || normalized.includes(":")) reject();

      if (!(await ownsDomain(normalized, storeId))) {
        reject();
      }
    }
  }

  if (!local && normalized.includes(":")) reject();

  const protocol = local ? "http" : "https";
  const url = new URL(`${protocol}://${normalized}`);

  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) reject();

  return url.origin;
}
