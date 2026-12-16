import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";

type Fixture = Awaited<
  ReturnType<typeof createAuthHttpTestFixture>
>;

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("HTTP account and session isolation DEV acceptance", () => {
  it("isolates two users, counters and signed sessions", async () => {
    const a = await createAuthHttpTestFixture();
    const { db, base } = a;

    let b: Fixture | undefined;
    let removedA = false;

    async function signIn(
      fixture: Fixture,
      password: string,
    ) {
      return fetch(`${base}/api/auth/sign-in/email`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          Origin: base,
        },
        body: JSON.stringify({
          email: fixture.email,
          password,
        }),
      });
    }

    async function failedSignIn(fixture: Fixture) {
      const response = await signIn(
        fixture,
        fixture.password + "-incorrect",
      );

      expect(response.status).toBe(401);

      const body = await response.json();

      expect(body.code)
        .toBe("INVALID_EMAIL_OR_PASSWORD");

      expect(body.token).toBeUndefined();

      expect(await db.session.count({
        where: { userId: fixture.userId },
      })).toBe(0);

      const row =
        await db.authThrottle.findUniqueOrThrow({
          where: { key: fixture.key },
        });

      expect(row.count).toBe(1);

      return row;
    }

    async function successfulSignIn(fixture: Fixture) {
      const response = await signIn(
        fixture,
        fixture.password,
      );

      expect(response.status).toBe(200);

      const body = await response.json();

      expect(body.user?.id === fixture.userId)
        .toBe(true);

      expect(body.user?.email === fixture.email)
        .toBe(true);

      const cookies = response.headers.getSetCookie();

      const sessionCookies = cookies.filter(
        (cookie) => /^[^=;]*session_token=/i.test(cookie),
      );

      expect(sessionCookies.length).toBe(1);

      const cookie = sessionCookies[0].split(";")[0];

      expect(cookie.includes("=")).toBe(true);

      const sessions = await db.session.findMany({
        where: { userId: fixture.userId },
      });

      expect(sessions).toHaveLength(1);

      expect(sessions[0].token === body.token)
        .toBe(true);

      expect(await db.authThrottle.findUnique({
        where: { key: fixture.key },
      })).toBeNull();

      return {
        cookie,
        sessionId: sessions[0].id,
        token: sessions[0].token,
      };
    }

    async function getSession(cookie?: string) {
      const response = await fetch(
        `${base}/api/auth/get-session?disableCookieCache=true&disableRefresh=true`,
        {
          method: "GET",
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
          headers: {
            Origin: base,
            ...(cookie ? { Cookie: cookie } : {}),
          },
        },
      );

      expect(response.status).toBe(200);

      return response.json();
    }

    async function assertRemoved(fixture: Fixture) {
      expect(await db.user.count({
        where: { id: fixture.userId },
      })).toBe(0);

      expect(await db.account.count({
        where: { id: fixture.accountId },
      })).toBe(0);

      expect(await db.session.count({
        where: { userId: fixture.userId },
      })).toBe(0);

      expect(await db.authThrottle.count({
        where: { key: fixture.key },
      })).toBe(0);
    }

    try {
      b = await createAuthHttpTestFixture();

      expect(a.userId !== b.userId).toBe(true);
      expect(a.key !== b.key).toBe(true);

      console.log("Waiting for the initial IP window");

      await delay(11000);

      const counterA = await failedSignIn(a);
      const counterB = await failedSignIn(b);

      expect(await db.authThrottle.findUnique({
        where: { key: a.key },
      })).toEqual(counterA);

      expect(await db.authThrottle.findUnique({
        where: { key: b.key },
      })).toEqual(counterB);

      console.log("PASS: Independent account counters");

      const sessionA = await successfulSignIn(a);

      expect(await db.authThrottle.findUnique({
        where: { key: b.key },
      })).toEqual(counterB);

      expect(await db.session.count({
        where: { userId: b.userId },
      })).toBe(0);

      console.log("PASS: Login A did not reset counter B");

      console.log("Waiting for the next IP window");

      await delay(11000);

      const sessionB = await successfulSignIn(b);

      expect(sessionA.sessionId !== sessionB.sessionId)
        .toBe(true);

      expect(sessionA.token !== sessionB.token)
        .toBe(true);

      expect(sessionA.cookie !== sessionB.cookie)
        .toBe(true);

      console.log("PASS: Independent sessions and cookies");

      const currentA = await getSession(sessionA.cookie);
      const currentB = await getSession(sessionB.cookie);

      expect(currentA?.user?.id === a.userId).toBe(true);
      expect(currentA?.user?.email === a.email).toBe(true);

      expect(
        currentA?.session?.id === sessionA.sessionId,
      ).toBe(true);

      expect(currentA?.session?.userId === a.userId)
        .toBe(true);

      expect(currentB?.user?.id === b.userId).toBe(true);
      expect(currentB?.user?.email === b.email).toBe(true);

      expect(
        currentB?.session?.id === sessionB.sessionId,
      ).toBe(true);

      expect(currentB?.session?.userId === b.userId)
        .toBe(true);

      expect(await getSession()).toBeNull();

      console.log("PASS: Cookie A resolves only user A");
      console.log("PASS: Cookie B resolves only user B");
      console.log("PASS: Anonymous request has no session");

      await a.cleanup();
      removedA = true;

      await assertRemoved(a);

      expect(await getSession(sessionA.cookie))
        .toBeNull();

      const remainingB =
        await getSession(sessionB.cookie);

      expect(remainingB?.user?.id === b.userId)
        .toBe(true);

      expect(
        remainingB?.session?.id === sessionB.sessionId,
      ).toBe(true);

      expect(await db.session.count({
        where: { userId: b.userId },
      })).toBe(1);

      expect(await db.account.count({
        where: { id: b.accountId },
      })).toBe(1);

      console.log("PASS: Removed user A cannot reuse cookie");
      console.log("PASS: User B remains authenticated");
      console.log("PASS: Deletion isolated to user A");
    } finally {
      try {
        try {
          if (!removedA) {
            await a.cleanup();
          }

          await assertRemoved(a);
        } finally {
          if (b) {
            await b.cleanup();
            await assertRemoved(b);
          }
        }

        console.log("PASS: Both synthetic users removed");
        console.log("PASS: Both credential accounts removed");
        console.log("PASS: Both sessions removed");
        console.log("PASS: Both throttle records removed");
      } finally {
        await db.$disconnect();
      }
    }
  }, 150000);
});
