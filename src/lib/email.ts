import "server-only";

import { Resend } from "resend";

type EmailContent =
  | { html: string; text?: string }
  | { html?: string; text: string };

export type TransactionalEmailInput = EmailContent & {
  to: string | string[];
  subject: string;
};

export type EmailSendResult =
  | { ok: true; id: string }
  | {
      ok: false;
      code: "EMAIL_NOT_CONFIGURED" | "EMAIL_SEND_FAILED";
    };

let resendClient: Resend | null = null;
let resendClientKey: string | null = null;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (!apiKey) return null;

  if (!resendClient || resendClientKey !== apiKey) {
    resendClient = new Resend(apiKey);
    resendClientKey = apiKey;
  }

  return resendClient;
}

export async function sendTransactionalEmail(
  input: TransactionalEmailInput,
): Promise<EmailSendResult> {
  const from = process.env.RESEND_FROM_EMAIL?.trim();

  if (!from || !process.env.RESEND_API_KEY?.trim()) {
    return { ok: false, code: "EMAIL_NOT_CONFIGURED" };
  }

  if (
    !input.subject.trim() ||
    (Array.isArray(input.to)
      ? input.to.length === 0 || input.to.some((value) => !value.trim())
      : !input.to.trim()) ||
    (!input.html?.trim() && !input.text?.trim())
  ) {
    return { ok: false, code: "EMAIL_SEND_FAILED" };
  }

  try {
    const client = getResendClient();

    if (!client) {
      return { ok: false, code: "EMAIL_NOT_CONFIGURED" };
    }

    const response = await client.emails.send({
      ...input,
      from,
    });

    if (response.error || !response.data?.id) {
      return { ok: false, code: "EMAIL_SEND_FAILED" };
    }

    return {
      ok: true,
      id: response.data.id,
    };
  } catch {
    return { ok: false, code: "EMAIL_SEND_FAILED" };
  }
}
