import { verifyPassword } from "better-auth/crypto";
import { describe, expect, it } from "vitest";
import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("Synthetic auth HTTP fixture DEV acceptance", () => {
  it("creates an isolated credential user and removes it", async () => {
    const fixture = await createAuthHttpTestFixture();

    const {
      db,
      userId,
      accountId,
      email,
      password,
      key,
      cleanup,
    } = fixture;

    try {
      const user = await db.user.findUniqueOrThrow({
        where: { id: userId },
        include: {
          accounts: true,
          sessions: true,
          platformMemberships: true,
          storeMemberships: true,
          sellerMemberships: true,
          customerProfile: true,
        },
      });

      expect(user.email).toBe(email);
      expect(user.email.endsWith("@example.invalid"))
        .toBe(true);

      expect(user.emailVerified).toBe(true);

      expect(user.accounts).toHaveLength(1);

      const account = user.accounts[0];

      expect(account.id).toBe(accountId);
      expect(account.accountId).toBe(userId);
      expect(account.userId).toBe(userId);
      expect(account.providerId).toBe("credential");

      expect(account.password).toBeTruthy();
      expect(account.password).not.toBe(password);

      if (!account.password) {
        throw new Error("MISSING_SYNTHETIC_PASSWORD_HASH");
      }

      expect(await verifyPassword({
        hash: account.password,
        password,
      })).toBe(true);

      expect(await verifyPassword({
        hash: account.password,
        password: password + "-incorrect",
      })).toBe(false);

      expect(user.sessions).toHaveLength(0);
      expect(user.platformMemberships).toHaveLength(0);
      expect(user.storeMemberships).toHaveLength(0);
      expect(user.sellerMemberships).toHaveLength(0);
      expect(user.customerProfile).toBeNull();

      expect(await db.authThrottle.findUnique({
        where: { key },
      })).toBeNull();

      console.log("PASS: Synthetic user created");
      console.log("PASS: Credential account contract");
      console.log("PASS: Original Better Auth password verification");
      console.log("PASS: Incorrect password rejected");
      console.log("PASS: No sessions or memberships");
      console.log("PASS: No customer profile");
      console.log("PASS: No pre-existing throttle");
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
        console.log("PASS: No remaining sessions");
        console.log("PASS: No remaining throttle records");
      } finally {
        await db.$disconnect();
      }
    }
  }, 60000);
});
