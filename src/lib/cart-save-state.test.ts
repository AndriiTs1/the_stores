import { describe, expect, it } from "vitest";
import { isCartSaved } from "./cart-save-state";

const saved = {
  scheduled: 0,
  pending: 0,
  inFlight: 0,
  failed: 0,
};

describe("isCartSaved", () => {
  it("allows navigation when all changes are saved", () => {
    expect(isCartSaved(saved)).toBe(true);
  });

  it("blocks while a debounced change is scheduled", () => {
    expect(isCartSaved({ ...saved, scheduled: 1 })).toBe(false);
  });

  it("blocks while an update is pending", () => {
    expect(isCartSaved({ ...saved, pending: 1 })).toBe(false);
  });

  it("blocks while a request is in flight", () => {
    expect(isCartSaved({ ...saved, inFlight: 1 })).toBe(false);
  });

  it("blocks after a failed save", () => {
    expect(isCartSaved({ ...saved, failed: 1 })).toBe(false);
  });

  it("blocks with multiple outstanding changes", () => {
    expect(isCartSaved({
      scheduled: 2,
      pending: 3,
      inFlight: 2,
      failed: 1,
    })).toBe(false);
  });

  it("allows navigation only after successful recovery", () => {
    expect(isCartSaved({ ...saved, failed: 1 })).toBe(false);
    expect(isCartSaved({ ...saved, inFlight: 1 })).toBe(false);
    expect(isCartSaved(saved)).toBe(true);
  });
});
