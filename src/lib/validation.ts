import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";
import { z } from "zod";
import type { Locale } from "./i18n";
import { DEFAULT_DELIVERY_COUNTRIES } from "./delivery-market";
import { EUROPE_COUNTRIES } from "./country-registry";
import { normalizeCheckoutPhone } from "./phone-market";

/**
 * One zod schema per form, shared by the browser (react-hook-form) and the Server Action.
 * Error messages are codes; errorText() turns them into text in the page language.
 */

export const COUNTRIES = DEFAULT_DELIVERY_COUNTRIES;

export const SALUTATIONS = ["", "mr", "ms"] as const;

const requiredText = () => z.string({ error: "required" }).trim().min(1, "required");

/**
 * Checkout text must remain compatible with international
 * names and addresses without accepting control characters.
 */
function isCheckoutSingleLine(value: string): boolean {
  return !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value);
}

function hasCheckoutLetter(value: string): boolean {
  return /\p{L}/u.test(value);
}

function hasCheckoutAddressContent(value: string): boolean {
  return /[\p{L}\p{N}]/u.test(value);
}

/**
 * Shared personal name contract for Account and Checkout.
 * Existing orders retain their full-name representation.
 */
const personalNamePart = () =>
  z.string({ error: "required" })
    .refine(isCheckoutSingleLine, "invalid")
    .pipe(
      requiredText()
        .max(CHECKOUT_FIELD_LIMITS.name, "tooLong")
        .refine(hasCheckoutLetter, "invalid"),
    );

export function formatPersonalName(
  firstName: string,
  lastName: string,
): string {
  return `${firstName.trim()} ${lastName.trim()}`;
}

export const personalNameSchema = z
  .object({
    firstName: personalNamePart(),
    lastName: personalNamePart(),
  })
  .superRefine((value, ctx) => {
    if (
      formatPersonalName(value.firstName, value.lastName)
        .length > CHECKOUT_FIELD_LIMITS.name
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["lastName"],
        message: "tooLong",
      });
    }
  });

export const checkoutSchema = z.object({
  salutation: z.enum(SALUTATIONS, { error: "invalid" }).optional(),
  addressDetails: z
    .string()
    .trim()
    .max(CHECKOUT_FIELD_LIMITS.addressDetails, "tooLong")
    .refine(isCheckoutSingleLine, "invalid")
    .optional(),
  email: requiredText()
    .max(CHECKOUT_FIELD_LIMITS.email, "tooLong")
    .pipe(z.email({ error: "email" })),
  phone: z
    .string()
    .trim()
    .max(CHECKOUT_FIELD_LIMITS.phone, "tooLong")
    .transform((value, ctx) => {
      const normalized = normalizeCheckoutPhone(value);

      if (normalized === null) {
        ctx.addIssue({
          code: "custom",
          message: "phone",
        });

        return z.NEVER;
      }

      return normalized;
    })
    .optional(),
  name: requiredText()
    .min(2, "tooShort")
    .max(CHECKOUT_FIELD_LIMITS.name, "tooLong")
    .refine(isCheckoutSingleLine, "invalid")
    .refine(hasCheckoutLetter, "invalid"),
  street: requiredText()
    .min(3, "tooShort")
    .max(CHECKOUT_FIELD_LIMITS.street, "tooLong")
    .refine(isCheckoutSingleLine, "invalid")
    .refine(hasCheckoutAddressContent, "invalid"),
  zip: requiredText().regex(/^\d{4}$/, "zip"), // Swiss / Liechtenstein postcodes
  city: requiredText()
    .min(2, "tooShort")
    .max(CHECKOUT_FIELD_LIMITS.city, "tooLong")
    .refine(isCheckoutSingleLine, "invalid")
    .refine(hasCheckoutLetter, "invalid"),
  country: z.enum(COUNTRIES, { error: "country" }),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

/**
 * Browser form contract: separate personal names.
 * The persisted order contract remains CheckoutInput.
 */
export const checkoutFormSchema = checkoutSchema
  .omit({ name: true })
  .extend({
    firstName: personalNamePart(),
    lastName: personalNamePart(),
  })
  .superRefine((value, ctx) => {
    if (
      formatPersonalName(value.firstName, value.lastName)
        .length > CHECKOUT_FIELD_LIMITS.name
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["lastName"],
        message: "tooLong",
      });
    }
  });

export type CheckoutFormInput =
  z.infer<typeof checkoutFormSchema>;

/**
 * Account addresses are independent of delivery coverage.
 * Reuse the existing contact validation without changing
 * the checkout or persisted order contract.
 */
export const ACCOUNT_POSTCODE_MAX_LENGTH = 16;

export const accountProfileSchema = checkoutSchema
  .omit({ name: true, country: true, zip: true })
  .extend({
    firstName: personalNamePart(),
    lastName: personalNamePart(),
    country: z.enum(EUROPE_COUNTRIES, { error: "country" }),
    zip: z
      .string({ error: "required" })
      .refine(isCheckoutSingleLine, "invalid")
      .pipe(
        z.string()
          .trim()
          .max(ACCOUNT_POSTCODE_MAX_LENGTH, "tooLong")
          .refine(
            (value) =>
              value === "" ||
              /^[\p{L}\p{N}][\p{L}\p{N} -]*$/u.test(value),
            "invalid",
          ),
      ),
  })
  .superRefine((value, ctx) => {
    const personal = personalNameSchema.safeParse({
      firstName: value.firstName,
      lastName: value.lastName,
    });

    if (!personal.success) {
      for (const issue of personal.error.issues) {
        ctx.addIssue({
          code: "custom",
          path: issue.path,
          message: issue.message,
        });
      }
    }

    if (
      (value.country === "CH" || value.country === "LI") &&
      !/^\d{4}$/.test(value.zip)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["zip"],
        message: value.zip ? "zip" : "required",
      });
    }
  });

export type AccountProfileInput =
  z.infer<typeof accountProfileSchema>;



/**
 * Accept split names from the new checkout interface while
 * preserving the existing validated order representation.
 */
export function parseCheckoutContact(
  input: Record<string, unknown>,
) {
  const { firstName, lastName, ...contact } = input;

  if (
    Object.hasOwn(input, "firstName") ||
    Object.hasOwn(input, "lastName")
  ) {
    if (Object.hasOwn(input, "name")) {
      return {
        success: false as const,
        fieldErrors: { firstName: "invalid" },
      };
    }

    const personal = personalNameSchema.safeParse({
      firstName,
      lastName,
    });

    if (!personal.success) {
      return {
        success: false as const,
        fieldErrors: toFieldErrors(personal.error),
      };
    }

    contact.name = formatPersonalName(
      personal.data.firstName,
      personal.data.lastName,
    );
  }

  const parsed = checkoutSchema.safeParse(contact);

  if (!parsed.success) {
    return {
      success: false as const,
      fieldErrors: toFieldErrors(parsed.error),
    };
  }

  return {
    success: true as const,
    data: parsed.data,
  };
}


export const PRODUCT_STATUSES = ["DRAFT", "ACTIVE", "ARCHIVED"] as const;
export const ORDER_STATUSES = ["PENDING", "PAID", "FULFILLED", "CANCELLED", "REFUNDED"] as const;

/** "49.90" / "49,9" / "49" → 4990 Rappen. */
const priceSchema = z
  .string({ error: "required" })
  .trim()
  .min(1, "required")
  .regex(/^\d{1,6}([.,]\d{1,2})?$/, "price")
  .transform((v) => Math.round(Number(v.replace(",", ".")) * 100));

const stockSchema = z
  .string({ error: "required" })
  .trim()
  .min(1, "required")
  .regex(/^\d{1,6}$/, "stock")
  .transform(Number);

const optionalText = z.string().trim().max(200, "tooLong").optional();

/** Admin product form. Field names: title_de, prices.<variantId>, stock.<inventoryLevelId>. */
export const productUpdateSchema = z.object({
  status: z.enum(PRODUCT_STATUSES, { error: "status" }),
  title_de: requiredText().max(200, "tooLong"),
  title_fr: optionalText,
  title_it: optionalText,
  title_en: optionalText,
  prices: z.record(z.string(), priceSchema),
  stock: z.record(z.string(), stockSchema),
});

export const orderStatusSchema = z.enum(ORDER_STATUSES);

/** Add to cart from the product page: 1..99 of an existing variant (stock is checked on the server). */
export const addToCartSchema = z.object({
  variantId: z.string({ error: "variant" }).min(1, "variant"),
  quantity: z
    .union([z.number(), z.string().trim().regex(/^\d+$/, "quantity").transform(Number)], { error: "quantity" })
    .pipe(z.number().int().min(1, "quantity").max(99, "quantity")),
});

/** Cart line update — from the stepper (number) or the no-JS form (string). 0 removes the line. */
export const cartLineSchema = z.object({
  variantId: z.string().min(1),
  // "" is rejected (not coerced to 0), so an emptied field never removes the line.
  quantity: z
    .union([z.number(), z.string().trim().regex(/^\d+$/).transform(Number)])
    .pipe(z.number().int().min(0).max(99)),
});

/** Admin sign-in page: the store's slug ("demo"), as in demo.<root domain> or /s/demo. */
export const adminLoginSchema = z.object({
  shop: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{0,62}$/),
});

export type FieldErrors = Record<string, string>;

/** First error code per field, keyed by the dotted path ("email", "prices.<id>"). */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".");
    out[key] ??= issue.message;
  }
  return out;
}

const deErrors = {
  required: "Pflichtfeld.",
  email: "Bitte gib eine gültige E-Mail-Adresse ein.",
  phone: "Bitte gib eine gültige Telefonnummer aus einer unterstützten Region ein.",
  tooShort: "Zu kurz.",
  tooLong: "Zu lang.",
  zip: "Die PLZ hat genau 4 Ziffern.",
  country: "Bitte wähle ein Land.",
  price: "Preis im Format 49.90.",
  stock: "Ganze Zahl ab 0.",
  status: "Ungültiger Status.",
  invalid: "Ungültiger Wert.",
  quantity: "Bitte eine Menge von 1 bis 99 wählen.",
  variant: "Diese Variante ist nicht verfügbar.",
};

export type ErrorCode = keyof typeof deErrors;

/** Every locale must define every code. */
const messages: Record<Locale, Record<ErrorCode, string>> = {
  de: deErrors,
  fr: {
    required: "Champ obligatoire.",
    email: "Veuillez saisir une adresse e-mail valide.",
    phone: "Veuillez saisir un numéro de téléphone valide d’une région prise en charge.",
    tooShort: "Trop court.",
    tooLong: "Trop long.",
    zip: "Le NPA comporte exactement 4 chiffres.",
    country: "Veuillez choisir un pays.",
    price: "Prix au format 49.90.",
    stock: "Nombre entier à partir de 0.",
    status: "Statut non valide.",
    invalid: "Valeur non valide.",
    quantity: "Veuillez choisir une quantité de 1 à 99.",
    variant: "Cette variante n'est pas disponible.",
  },
  it: {
    required: "Campo obbligatorio.",
    email: "Inserisci un indirizzo e-mail valido.",
    phone: "Inserisci un numero di telefono valido di una regione supportata.",
    tooShort: "Troppo corto.",
    tooLong: "Troppo lungo.",
    zip: "Il NPA ha esattamente 4 cifre.",
    country: "Scegli un paese.",
    price: "Prezzo nel formato 49.90.",
    stock: "Numero intero da 0.",
    status: "Stato non valido.",
    invalid: "Valore non valido.",
    quantity: "Scegli una quantità da 1 a 99.",
    variant: "Questa variante non è disponibile.",
  },
  en: {
    required: "Required.",
    email: "Please enter a valid email address.",
    phone: "Please enter a valid phone number from a supported region.",
    tooShort: "Too short.",
    tooLong: "Too long.",
    zip: "The postcode has exactly 4 digits.",
    country: "Please choose a country.",
    price: "Price in the format 49.90.",
    stock: "Whole number from 0.",
    status: "Invalid status.",
    invalid: "Invalid value.",
    quantity: "Please choose a quantity from 1 to 99.",
    variant: "This variant is not available.",
  },
};

export function errorText(code: string | undefined, locale: string): string {
  if (!code) return "";
  const m = messages[locale as Locale] ?? messages.de;
  return code in m ? m[code as ErrorCode] : m.invalid;
}
