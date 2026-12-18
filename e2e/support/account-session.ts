import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { expect, type Page } from "@playwright/test";

/**
 * Playwright side of the DEV customer bridge (customer-test-bridge.mts):
 * no Prisma here, only the JSON Lines protocol and the real sign-in form.
 */

export type Customer = { userId: string; email: string; password: string };

export type Inspection = {
  users: number;
  accounts: number;
  sessions: number;
  profiles: {
    userId: string;
    firstName: string;
    lastName: string;
    salutation: string | null;
    phone: string | null;
    addresses: {
      country: string;
      zip: string;
      city: string;
      street: string;
      addressDetails: string | null;
      isDefault: boolean;
    }[];
  }[];
};

export type Isolation = {
  userId: string;
  profiles: number;
  addresses: number;
  foreignAddresses: number;
}[];

export type Cleanup = {
  removed: string[];
  remaining: {
    userId: string;
    users: number;
    accounts: number;
    sessions: number;
    profiles: number;
    addresses: number;
  }[];
};

export type Bridge = Awaited<ReturnType<typeof startBridge>>;

export const ORIGIN = "http://localhost:3000";

/**
 * Starts a tsx bridge and waits until its environment checks passed: the DEV customer bridge by default, or
 * e2e/support/customer-auth-bridge.mts (the SIGN OUT tests on customer-auth-test).
 */
export async function startBridge(script = "e2e/support/customer-test-bridge.mts") {
  const child: ChildProcess = spawn(
    "node_modules/.bin/tsx",
    [script],
    { stdio: ["pipe", "pipe", "inherit"], env: process.env },
  );

  const pending = new Map<number, (line: Record<string, unknown>) => void>();
  let nextId = 0;
  let markReady: () => void;
  let markFailed: (error: Error) => void;

  const ready = new Promise<void>((resolve, reject) => {
    markReady = resolve;
    markFailed = reject;
  });

  const exited = new Promise<number | null>((resolve) => {
    child.on("exit", (code) => {
      markFailed(new Error(`CUSTOMER_TEST_BRIDGE_EXITED ${code}`));

      for (const settle of pending.values()) {
        settle({ ok: false, error: "CUSTOMER_TEST_BRIDGE_EXITED" });
      }

      resolve(code);
    });
  });

  createInterface({ input: child.stdout! }).on("line", (text) => {
    const line = JSON.parse(text) as Record<string, unknown>;

    if (line.ready === true) {
      markReady();
      return;
    }

    pending.get(line.id as number)?.(line);
    pending.delete(line.id as number);
  });

  await ready;

  async function request<T>(command: string, args: object = {}) {
    const id = nextId++;

    const line = await new Promise<Record<string, unknown>>((resolve) => {
      pending.set(id, resolve);
      child.stdin!.write(`${JSON.stringify({ id, command, ...args })}\n`);
    });

    if (line.ok !== true) throw new Error(String(line.error));

    return line.result as T;
  }

  async function stop(cleanedUp: boolean) {
    try {
      // After a failure the bridge still removes its customers here.
      if (!cleanedUp) await request("cleanup");
    } finally {
      if (child.exitCode === null) {
        await request("shutdown").catch(() => {});
        child.stdin!.end();
      }

      const timeout = setTimeout(() => child.kill("SIGTERM"), 30000);
      const code = await exited;
      clearTimeout(timeout);

      expect(code, "bridge exit code").toBe(0);
    }
  }

  return { request, stop };
}

/** Expects that the bridge removed exactly these customers and nothing of them remains. */
export function expectRemoved(removal: Cleanup, userIds: string[]) {
  expect(removal.removed).toEqual(userIds);

  for (const remaining of removal.remaining) {
    expect(remaining).toEqual({
      userId: remaining.userId,
      users: 0,
      accounts: 0,
      sessions: 0,
      profiles: 0,
      addresses: 0,
    });
  }
}

export function formField(page: Page, name: string) {
  return page.locator(`form [name="${name}"]:visible`);
}

/** Signs in through the real Account form (DE) and waits for the Account Center. */
export async function signIn(page: Page, customer: Customer, account: string) {
  await page.goto(account);

  await page.locator("#login-email").fill(customer.email);
  await page.locator("#login-password").fill(customer.password);

  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/auth/sign-in/email"),
  );

  await page.getByRole("button", { name: "Anmelden", exact: true }).click();

  expect((await response).status()).toBe(200);

  await page.waitForURL(`**${account}`);
  await expect(formField(page, "firstName")).toBeVisible();
}

export async function signOut(page: Page) {
  const response = await page.request.post("/api/auth/sign-out", {
    headers: { Origin: ORIGIN },
    data: {},
  });

  expect(response.status()).toBe(200);
  expect(await sessionUserId(page)).toBeNull();
}

export async function sessionUserId(page: Page) {
  const response = await page.request.get(
    "/api/auth/get-session?disableCookieCache=true",
  );

  expect(response.status()).toBe(200);

  const session = await response.json() as { user?: { id?: string } } | null;

  return session?.user?.id ?? null;
}
