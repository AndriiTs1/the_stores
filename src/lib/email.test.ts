import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock, constructorMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
  constructorMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("resend", () => ({
  Resend: class Resend {
    emails = { send: sendMock };

    constructor() {
      constructorMock();
    }
  },
}));

import { sendTransactionalEmail } from "./email";

describe("sendTransactionalEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "test-api-key";
    process.env.RESEND_FROM_EMAIL = "onboarding@resend.dev";
  });

  it("sends a transactional email and returns its ID", async () => {
    sendMock.mockResolvedValue({
      data: { id: "email-test-123" },
      error: null,
    });

    await expect(
      sendTransactionalEmail({
        to: "customer@example.com",
        subject: "Verify your email",
        text: "Verification message",
      }),
    ).resolves.toEqual({
      ok: true,
      id: "email-test-123",
    });

    expect(sendMock).toHaveBeenCalledWith({
      from: "onboarding@resend.dev",
      to: "customer@example.com",
      subject: "Verify your email",
      text: "Verification message",
    });
  });

  it("does not initialize Resend without an API key", async () => {
    delete process.env.RESEND_API_KEY;

    await expect(
      sendTransactionalEmail({
        to: "customer@example.com",
        subject: "Test",
        text: "Test message",
      }),
    ).resolves.toEqual({
      ok: false,
      code: "EMAIL_NOT_CONFIGURED",
    });

    expect(constructorMock).not.toHaveBeenCalled();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("does not send when the sender is missing", async () => {
    delete process.env.RESEND_FROM_EMAIL;

    await expect(
      sendTransactionalEmail({
        to: "customer@example.com",
        subject: "Test",
        text: "Test message",
      }),
    ).resolves.toEqual({
      ok: false,
      code: "EMAIL_NOT_CONFIGURED",
    });

    expect(sendMock).not.toHaveBeenCalled();
  });

  it("handles API errors without exposing provider details", async () => {
    sendMock.mockResolvedValue({
      data: null,
      error: {
        message: "Sensitive provider response",
        statusCode: 401,
        name: "invalid_api_key",
      },
    });

    const result = await sendTransactionalEmail({
      to: "customer@example.com",
      subject: "Test",
      text: "Test message",
    });

    expect(result).toEqual({
      ok: false,
      code: "EMAIL_SEND_FAILED",
    });

    expect(JSON.stringify(result)).not.toContain(
      "Sensitive provider response",
    );
  });

  it("handles unexpected SDK exceptions", async () => {
    sendMock.mockRejectedValue(
      new Error("Sensitive transport details"),
    );

    await expect(
      sendTransactionalEmail({
        to: "customer@example.com",
        subject: "Test",
        text: "Test message",
      }),
    ).resolves.toEqual({
      ok: false,
      code: "EMAIL_SEND_FAILED",
    });
  });

  it("rejects empty email content before sending", async () => {
    await expect(
      sendTransactionalEmail({
        to: "customer@example.com",
        subject: "Test",
        text: "   ",
      }),
    ).resolves.toEqual({
      ok: false,
      code: "EMAIL_SEND_FAILED",
    });

    expect(sendMock).not.toHaveBeenCalled();
  });
});
