import { describe, expect, it, vi } from "vitest";
import { createCartUpdateQueue } from "./cart-update-queue";

describe("createCartUpdateQueue", () => {
  it("executes operations in submission order", async () => {
    const queue = createCartUpdateQueue();
    const calls: string[] = [];

    const first = queue.enqueue(async () => {
      calls.push("first");
      return 1;
    });

    const second = queue.enqueue(async () => {
      calls.push("second");
      return 2;
    });

    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(calls).toEqual(["first", "second"]);
  });

  it("waits for the previous operation to finish", async () => {
    const queue = createCartUpdateQueue();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const first = queue.enqueue(() => gate);
    const next = vi.fn(async () => "saved");
    const second = queue.enqueue(next);

    await Promise.resolve();
    expect(next).not.toHaveBeenCalled();

    release();

    await first;
    expect(await second).toBe("saved");
    expect(next).toHaveBeenCalledOnce();
  });

  it("propagates an operation failure to its caller", async () => {
    const queue = createCartUpdateQueue();

    await expect(
      queue.enqueue(async () => {
        throw new Error("Save failed");
      }),
    ).rejects.toThrow("Save failed");
  });

  it("continues processing after a rejected operation", async () => {
    const queue = createCartUpdateQueue();

    const failed = queue.enqueue(async () => {
      throw new Error("Save failed");
    });

    const successful = queue.enqueue(async () => "saved");

    await expect(failed).rejects.toThrow("Save failed");
    await expect(successful).resolves.toBe("saved");
  });

  it("keeps separate queue instances independent", async () => {
    const firstQueue = createCartUpdateQueue();
    const secondQueue = createCartUpdateQueue();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const pending = firstQueue.enqueue(() => gate);

    try {
      await expect(
        secondQueue.enqueue(async () => "independent"),
      ).resolves.toBe("independent");
    } finally {
      release();
      await pending;
    }
  });
});
