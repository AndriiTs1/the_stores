import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "./i18n";
import { getAuthMessages } from "./i18n-auth";

const expectedKeys = [
  "emailLabel",
  "emailPlaceholder",
  "passwordLabel",
  "passwordPlaceholder",
  "invalidEmail",
  "requiredPassword",
  "invalidCredentials",
  "incorrectCredentials",
  "emailNotVerified",
  "connectionError",
  "showPassword",
  "hidePassword",
  "signIn",
  "signingIn",
  "secureAccess",
  "rateLimited",
  "rateLimitedWithRetry",
  "serviceUnavailable",
  "unexpectedError",
].sort();

describe("Authentication localization", () => {
  it("preserves English as the default language", () => {
    expect(getAuthMessages()).toEqual(getAuthMessages("en"));
  });

  it("preserves the existing English authentication messages", () => {
    expect(getAuthMessages("en")).toEqual({
      emailLabel: "Email address",
      emailPlaceholder: "Enter your email address",
      passwordLabel: "Password",
      passwordPlaceholder: "Enter your password",
      invalidEmail: "Enter a valid email address",
      requiredPassword: "Enter your password",
      invalidCredentials: "Enter a valid email address and password.",
      incorrectCredentials: "Incorrect email or password. Please try again.",
      emailNotVerified: "Please verify your email address before signing in.",
      connectionError: "Unable to sign in. Check your connection and try again.",
      showPassword: "Show password",
      hidePassword: "Hide password",
      signIn: "Sign in",
      signingIn: "Signing in...",
      secureAccess: "Secure access to THE STORES",
      rateLimited: "Too many sign-in attempts. Please try again later.",
      rateLimitedWithRetry: "Too many sign-in attempts. Please try again in {seconds} s.",
      serviceUnavailable: "Sign-in is temporarily unavailable. Please try again later.",
      unexpectedError: "Unable to sign in. Please try again.",
    });
  });

  it.each(SUPPORTED_LOCALES)(
    "provides the complete translation contract for %s",
    (locale) => {
      const messages = getAuthMessages(locale);

      expect(Object.keys(messages).sort()).toEqual(expectedKeys);
      expect(Object.keys(messages)).toHaveLength(19);
    },
  );

  it.each(SUPPORTED_LOCALES)(
    "provides nonempty messages for %s",
    (locale) => {
      for (const value of Object.values(getAuthMessages(locale))) {
        expect(typeof value).toBe("string");
        expect(value.trim().length).toBeGreaterThan(0);
        expect(value).toBe(value.trim());
      }
    },
  );

  it.each(SUPPORTED_LOCALES)(
    "preserves the retry time placeholder for %s",
    (locale) => {
      const messages = getAuthMessages(locale);

      expect(
        messages.rateLimitedWithRetry.match(/[{]seconds[}]/g),
      ).toEqual(["{seconds}"]);

      expect(messages.rateLimited).not.toContain("{seconds}");
      expect(messages.serviceUnavailable).not.toContain("{seconds}");
      expect(messages.unexpectedError).not.toContain("{seconds}");
    },
  );

  it.each(["de", "fr", "it"] as const)(
    "provides localized authentication messages for %s",
    (locale) => {
      const messages = getAuthMessages(locale);
      const english = getAuthMessages("en");

      expect(messages.emailLabel).not.toBe(english.emailLabel);
      expect(messages.signIn).not.toBe(english.signIn);
      expect(messages.invalidEmail).not.toBe(english.invalidEmail);
      expect(messages.requiredPassword).not.toBe(english.requiredPassword);
      expect(messages.incorrectCredentials).not.toBe(english.incorrectCredentials);
      expect(messages.connectionError).not.toBe(english.connectionError);
      expect(messages.showPassword).not.toBe(english.showPassword);
      expect(messages.hidePassword).not.toBe(english.hidePassword);
      expect(messages.rateLimited).not.toBe(english.rateLimited);
      expect(messages.rateLimitedWithRetry).not.toBe(english.rateLimitedWithRetry);
      expect(messages.serviceUnavailable).not.toBe(english.serviceUnavailable);
      expect(messages.unexpectedError).not.toBe(english.unexpectedError);
    },
  );
});
