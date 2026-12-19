"use server";

import {
  saveCustomerProfile,
} from "@/lib/customer-profile-service";

export type SaveCustomerProfileResult =
  | { ok: true }
  | {
      ok: false;
      code:
        | "UNAUTHORIZED"
        | "EMAIL_NOT_VERIFIED"
        | "VALIDATION_ERROR"
        | "EMAIL_CHANGE_NOT_ALLOWED"
        | "SESSION_CHANGED"
        | "SAVE_FAILED";
    };

export async function saveCustomerProfileAction(
  input: unknown,
  viewBinding: unknown,
): Promise<SaveCustomerProfileResult> {
  try {
    return await saveCustomerProfile(input, viewBinding);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "UNAUTHORIZED") {
        return {
          ok: false,
          code: "UNAUTHORIZED",
        };
      }

      if (error.message === "EMAIL_NOT_VERIFIED") {
        return {
          ok: false,
          code: "EMAIL_NOT_VERIFIED",
        };
      }

      // The form was rendered for another session (another customer, an ended or renewed session).
      if (error.message === "VIEW_SESSION_MISMATCH") {
        return {
          ok: false,
          code: "SESSION_CHANGED",
        };
      }
    }

    console.error("Customer profile persistence failed");

    return {
      ok: false,
      code: "SAVE_FAILED",
    };
  }
}
