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
        | "SAVE_FAILED";
    };

export async function saveCustomerProfileAction(
  input: unknown,
): Promise<SaveCustomerProfileResult> {
  try {
    return await saveCustomerProfile(input);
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
    }

    console.error("Customer profile persistence failed");

    return {
      ok: false,
      code: "SAVE_FAILED",
    };
  }
}
