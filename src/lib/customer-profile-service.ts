import "server-only";

import { db } from "@/lib/db";
import { requireCustomerForView } from "@/lib/account-panel-state";
import { accountProfileSchema } from "@/lib/validation";

/**
 * Saves the profile of the customer of this request's session, and only from a page rendered for that session:
 * `viewBinding` is the page's opaque account-view binding (Stage 3.8d.3a), required.
 */
export async function saveCustomerProfile(input: unknown, viewBinding: unknown) {
  const access = await requireCustomerForView(viewBinding);

  const parsed = accountProfileSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
    } as const;
  }

  const values = parsed.data;

  if (
    values.email.trim().toLowerCase() !==
    access.email.trim().toLowerCase()
  ) {
    return {
      ok: false,
      code: "EMAIL_CHANGE_NOT_ALLOWED",
    } as const;
  }

  return db.$transaction(async (tx) => {
    const lockKey = `customer-profile:v1:${access.userId}`;

    await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${lockKey}, 0)
      )::text
    `;

    const profileData = {
      firstName: values.firstName,
      lastName: values.lastName,
      salutation: values.salutation || null,
      phone: values.phone || null,
    };

    const profile = await tx.customerProfile.upsert({
      where: {
        userId: access.userId,
      },
      create: {
        userId: access.userId,
        ...profileData,
      },
      update: profileData,
      select: {
        id: true,
      },
    });

    const addressData = {
      country: values.country,
      city: values.city,
      zip: values.zip,
      street: values.street,
      addressDetails: values.addressDetails || null,
    };

    const defaultAddress =
      await tx.customerAddress.findFirst({
        where: {
          profileId: profile.id,
          isDefault: true,
        },
        select: {
          id: true,
        },
      });

    if (defaultAddress) {
      await tx.customerAddress.update({
        where: {
          id: defaultAddress.id,
          profileId: profile.id,
        },
        data: addressData,
      });
    } else {
      await tx.customerAddress.create({
        data: {
          profileId: profile.id,
          ...addressData,
          isDefault: true,
        },
      });
    }

    return {
      ok: true,
    } as const;
  });
}
