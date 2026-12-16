import "server-only";

import { db } from "@/lib/db";
import { accountProfileSchema } from "@/lib/validation";
import type { AccountProfileInput } from "@/lib/validation";
import { getCustomerAccess } from "@/lib/customer-authorization";

export async function getCustomerProfile() {
  const access = await getCustomerAccess();

  if (!access.allowed) {
    return {
      ok: false,
      code: access.reason,
    } as const;
  }

  const profile = await db.customerProfile.findUnique({
    where: {
      userId: access.userId,
    },
    select: {
      firstName: true,
      lastName: true,
      salutation: true,
      phone: true,
      addresses: {
        where: {
          isDefault: true,
        },
        take: 1,
        select: {
          country: true,
          city: true,
          zip: true,
          street: true,
          addressDetails: true,
        },
      },
    },
  });

  const address = profile?.addresses[0];

  const country = accountProfileSchema.shape.country.parse(
    address?.country ?? "CH",
  );

  const salutation =
    accountProfileSchema.shape.salutation.parse(
      profile?.salutation ?? "",
    );

  return {
    ok: true,
    hasProfile: profile !== null,
    values: {
      firstName: profile?.firstName ?? "",
      lastName: profile?.lastName ?? "",
      salutation,
      email: access.email,
      phone: profile?.phone ?? "",
      country,
      city: address?.city ?? "",
      zip: address?.zip ?? "",
      street: address?.street ?? "",
      addressDetails: address?.addressDetails ?? "",
    } satisfies AccountProfileInput,
  } as const;
}
