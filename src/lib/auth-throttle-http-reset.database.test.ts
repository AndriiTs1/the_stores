import { describe, expect, it } from "vitest";
import { setTimeout as delay } from "node:timers/promises";
import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("Account throttle HTTP reset DEV acceptance", () => {
  it("resets the counter only after successful sign-in", async () => {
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
        signal: AbortSignal.timeout(30000),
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

      expect(await db.session.count({
        where: { userId },
      })).toBe(0);

      await delay(11000);

      const failed = await signIn(password + "-incorrect");

      expect(failed.status).toBe(401);

      const failedBody = await failed.json();

      expect(failedBody.code)
        .toBe("INVALID_EMAIL_OR_PASSWORD");

      expect(failedBody.token).toBeUndefined();

      expect(
        failed.headers.get("set-cookie") ?? "",
      ).not.toMatch(/session_token/i);

      const counter = await db.authThrottle.findUniqueOrThrow({
        where: { key },
      });

      expect(counter.count).toBe(1);

      expect(await db.session.count({
        where: { userId },
      })).toBe(0);

      console.log("PASS: Incorrect password rejected");
      console.log("PASS: Failed attempt persisted");
      console.log("PASS: No session created on failure");

      const success = await signIn(password);

      expect(success.status).toBe(200);

      const body = await success.json();

      expect(body.user?.id === userId).toBe(true);
      expect(body.user?.email === email).toBe(true);

      expect(
        typeof body.token === "string" &&
        body.token.length > 0,
      ).toBe(true);

      expect(
        /session_token=/i.test(
          success.headers.get("set-cookie") ?? "",
        ),
      ).toBe(true);

      const sessions = await db.session.findMany({
        where: { userId },
      });

      expect(sessions).toHaveLength(1);

      expect(sessions[0].token === body.token)
        .toBe(true);

      expect(sessions[0].expiresAt.getTime())
        .toBeGreaterThan(Date.now());

      expect(await db.authThrottle.findUnique({
        where: { key },
      })).toBeNull();

      console.log("PASS: Correct password accepted");
      console.log("PASS: Authenticated user identity");
      console.log("PASS: Session cookie issued");
      console.log("PASS: Real database session created");
      console.log("PASS: Session token matches database");
      console.log("PASS: Session expiration valid");
      console.log("PASS: Account throttle reset automatically");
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

        console.log("PASS: Synthetic user removed");
        console.log("PASS: Credential account removed");
        console.log("PASS: Real session removed");
        console.log("PASS: No remaining throttle records");
      } finally {
        await db.$disconnect();
      }
    }
  }, 90000);
});
