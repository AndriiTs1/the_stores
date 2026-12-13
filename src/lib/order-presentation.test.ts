import { describe, expect, it } from "vitest";
import { getOrderPresentation } from "./order-presentation";

const locales = ["de", "fr", "it", "en"] as const;

const statuses = [
  "PENDING",
  "PAID",
  "FULFILLED",
  "CANCELLED",
  "REFUNDED",
] as const;

describe("Customer order presentation", () => {
  for (const locale of locales) {
    for (const status of statuses) {
      it(`renders ${status} in ${locale}`, () => {
        const result = getOrderPresentation(status, locale);

        expect(result.title.trim()).not.toBe("");
        expect(result.message.trim()).not.toBe("");

        expect(result.title).not.toBe(status);
        expect(result.message).not.toBe(status);

        expect(result.paid).toBe(
          status === "PAID" || status === "FULFILLED",
        );
      });
    }

    it(`distinguishes all order statuses in ${locale}`, () => {
      const titles = statuses.map(
        status => getOrderPresentation(status, locale).title,
      );

      expect(new Set(titles).size).toBe(statuses.length);
    });

    it(`does not show purchase success for pending orders in ${locale}`, () => {
      const pending = getOrderPresentation("PENDING", locale);
      const paid = getOrderPresentation("PAID", locale);

      expect(pending.paid).toBe(false);
      expect(pending.title).not.toBe(paid.title);
      expect(pending.message).not.toBe(paid.message);
    });
  }
});
