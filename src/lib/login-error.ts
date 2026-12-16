export type LoginFailure =
  | { kind: "incorrectCredentials" }
  | { kind: "emailNotVerified" }
  | { kind: "invalidCredentials" }
  | { kind: "rateLimited"; retryAfterSeconds: number | null }
  | { kind: "serviceUnavailable" }
  | { kind: "unexpectedError" };

function parseRetryAfterSeconds(
  value: string | null,
): number | null {
  if (value === null || !/^[0-9]+$/.test(value)) {
    return null;
  }

  const seconds = Number(value);

  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    return null;
  }

  return seconds;
}

export function classifyLoginFailure(
  response: Pick<Response, "status" | "headers">,
  errorCode?: unknown,
): LoginFailure {
  const { status, headers } = response;

  if (
    status === 403 &&
    errorCode === "EMAIL_NOT_VERIFIED"
  ) {
    return { kind: "emailNotVerified" };
  }

  if (status === 429) {
    return {
      kind: "rateLimited",
      retryAfterSeconds: parseRetryAfterSeconds(
        headers.get("x-retry-after"),
      ),
    };
  }

  if (status === 401) {
    return { kind: "incorrectCredentials" };
  }

  if (status === 403) {
    return { kind: "unexpectedError" };
  }

  if (status === 400 || status === 422) {
    return { kind: "invalidCredentials" };
  }

  if (status >= 500 && status <= 599) {
    return { kind: "serviceUnavailable" };
  }

  return { kind: "unexpectedError" };
}
