import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("Account throttle HTTP limit DEV acceptance", () => {
  it("blocks sign-in after exactly ten failed attempts", async () => {
    const fixture = await createAuthHttpTestFixture();

    const {
      base,
      db,
      userId,
      accountId,
      email,
      password,
      key,
      cleanup,
    } = fixture;

    async function signIn(inputPassword: string) {
      return fetch(`${base}/api/auth/sign-in/email`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          Origin: base,
        },
        body: JSON.stringify({
          email,
          password: inputPassword,
        }),
      });
    }

    try {
      expect(await db.authThrottle.count({
        where: { key },
      })).toBe(0);

      let generation: string | undefined;
      let expiration: number | undefined;

      console.log("Waiting for the initial IP window");

      await delay(11000);

      for (let attempt = 1; attempt <= 10; attempt++) {
        if (attempt > 1 && (attempt - 1) % 3 === 0) {
          console.log("Waiting for the next IP window");
          await delay(11000);
        }

        const response = await signIn(
          password + "-incorrect",
        );

        expect(response.status).toBe(401);

        const body = await response.json();

        expect(body.code)
          .toBe("INVALID_EMAIL_OR_PASSWORD");

        expect(body.token).toBeUndefined();

        expect(
          response.headers.get("set-cookie") ?? "",
        ).not.toMatch(/session_token/i);

        const row =
          await db.authThrottle.findUniqueOrThrow({
            where: { key },
          });

        expect(row.count).toBe(attempt);

        if (attempt === 1) {
          generation = row.generation;
          expiration = row.expiresAt.getTime();
        }

        expect(row.generation).toBe(generation);
        expect(row.expiresAt.getTime()).toBe(expiration);

        console.log(
          `PASS: Failed attempt ${attempt}/10 persisted`,
        );
      }

      expect(await db.session.count({
        where: { userId },
      })).toBe(0);

      const before =
        await db.authThrottle.findUniqueOrThrow({
          where: { key },
        });

      expect(before.count).toBe(10);

      expect(before.expiresAt.getTime())
        .toBeGreaterThan(Date.now());

      const blocked = await signIn(password);

      expect(blocked.status).toBe(429);

      const blockedBody = await blocked.json();

      expect(blockedBody.code)
        .toBe("TOO_MANY_REQUESTS");

      expect(blockedBody.token).toBeUndefined();

      expect(
        blocked.headers.get("set-cookie") ?? "",
      ).not.toMatch(/session_token/i);

      expect(
        blocked.headers.get("x-retry-after"),
      ).toBeNull();

      const after =
        await db.authThrottle.findUniqueOrThrow({
          where: { key },
        });

      expect(after).toEqual(before);

      expect(await db.session.count({
        where: { userId },
      })).toBe(0);

      console.log("PASS: Exactly ten attempts allowed");
      console.log("PASS: Correct password blocked at limit");
      console.log("PASS: Account throttle HTTP 429");
      console.log("PASS: Counter remains unchanged");
      console.log("PASS: Generation remains unchanged");
      console.log("PASS: Expiration remains unchanged");
      console.log("PASS: No session created");
    } finally {
      try {
        await cleanup();

        expect(await db.user.count({
          where: { id: userId },
        })).toBe(0);

        expect(await db.account.count({
          where: { id: accountId },
        })).toBe(0);

        expect(await db.session.count({
          where: { userId },
        })).toBe(0);

        expect(await db.authThrottle.count({
          where: { key },
        })).toBe(0);

        console.log("PASS: All synthetic account data removed");
      } finally {
        await db.$disconnect();
      }
    }
  }, 180000);
});
