import { describe, expect, it, vi } from "vitest";
import { canPassNavigationGuards } from "./navigation-guards";

describe("canPassNavigationGuards", () => {
  it("allows navigation without registered guards", () => {
    expect(canPassNavigationGuards([])).toBe(true);
  });

  it("allows navigation when all guards agree", () => {
    expect(canPassNavigationGuards([
      () => true,
      () => true,
    ])).toBe(true);
  });

  it("blocks navigation during a pending save", () => {
    expect(canPassNavigationGuards([
      () => false,
    ])).toBe(false);
  });

  it("blocks navigation when one of several guards rejects it", () => {
    expect(canPassNavigationGuards([
      () => true,
      () => false,
      () => true,
    ])).toBe(false);
  });

  it("stops checking after the first rejection", () => {
    const next = vi.fn(() => true);

    expect(canPassNavigationGuards([
      () => false,
      next,
    ])).toBe(false);

    expect(next).not.toHaveBeenCalled();
  });

  it("allows navigation after a pending save completes", () => {
    let pending = true;
    const guards = new Set([() => !pending]);

    expect(canPassNavigationGuards(guards)).toBe(false);

    pending = false;

    expect(canPassNavigationGuards(guards)).toBe(true);
  });

  it("allows navigation after a blocking guard is removed", () => {
    const guard = () => false;
    const guards = new Set([guard]);

    expect(canPassNavigationGuards(guards)).toBe(false);

    guards.delete(guard);

    expect(canPassNavigationGuards(guards)).toBe(true);
  });
});
