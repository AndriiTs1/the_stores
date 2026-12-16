import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  runWithRequestState,
  runWithEndpointContext,
  type AuthEndpointContext,
} from "@better-auth/core/context";

vi.mock("server-only", () => ({}));

import {
  authThrottleRequestState,
  type AuthThrottleRequestState,
} from "./auth-throttle-state";

function createEndpoint(): AuthEndpointContext {
  return {
    path: "/sign-in/email",
    context: {},
  } as AuthEndpointContext;
}

async function runInRequest<T>(
  fn: () => Promise<T>,
): Promise<T> {
  return await runWithRequestState(
    new WeakMap(),
    () => runWithEndpointContext(createEndpoint(), fn),
  );
}

function createState(index: number): AuthThrottleRequestState {
  return {
    email: `synthetic-${index}@example.invalid`,
    snapshot: {
      count: index % 10 + 1,
      expiresAt: new Date("2026-12-15T12:00:00.000Z"),
      generation: randomUUID(),
    },
  };
}

describe("authThrottleRequestState", () => {
  it("initializes each request with an empty state", async () => {
    await runInRequest(async () => {
      expect(await authThrottleRequestState.get()).toBeNull();
    });
  });

  it("preserves the complete snapshot within a request", async () => {
    const state = createState(1);

    await runInRequest(async () => {
      await authThrottleRequestState.set(state);

      expect(await authThrottleRequestState.get())
        .toEqual(state);
    });
  });

  it("does not leak state into a subsequent request", async () => {
    await runInRequest(async () => {
      await authThrottleRequestState.set(createState(1));
    });

    await runInRequest(async () => {
      expect(await authThrottleRequestState.get()).toBeNull();
    });
  });

  it("isolates 100 overlapping request contexts", async () => {
    const states = Array.from(
      { length: 100 },
      (_, index) => createState(index),
    );

    let ready = 0;
    let release!: () => void;

    const barrier = new Promise<void>(resolve => {
      release = resolve;
    });

    const results = await Promise.all(
      states.map(state =>
        runInRequest(async () => {
          const initial = await authThrottleRequestState.get();

          await authThrottleRequestState.set(state);

          ready += 1;

          if (ready === states.length) {
            release();
          }

          await barrier;

          return {
            initial,
            final: await authThrottleRequestState.get(),
          };
        }),
      ),
    );

    expect(ready).toBe(100);

    results.forEach((result, index) => {
      expect(result.initial).toBeNull();
      expect(result.final).toEqual(states[index]);
    });
  });

  it("supports explicit state clearing", async () => {
    await runInRequest(async () => {
      await authThrottleRequestState.set(createState(1));
      await authThrottleRequestState.set(null);

      expect(await authThrottleRequestState.get()).toBeNull();
    });
  });

  it("isolates explicitly nested request contexts", async () => {
    const outer = createState(1);
    const inner = createState(2);

    await runInRequest(async () => {
      await authThrottleRequestState.set(outer);

      await runInRequest(async () => {
        expect(await authThrottleRequestState.get()).toBeNull();

        await authThrottleRequestState.set(inner);

        expect(await authThrottleRequestState.get())
          .toEqual(inner);
      });

      expect(await authThrottleRequestState.get())
        .toEqual(outer);
    });
  });

  it("rejects reads outside a request context", async () => {
    await expect(authThrottleRequestState.get())
      .rejects.toThrow("No request state found");
  });

  it("rejects writes outside a request context", async () => {
    await expect(authThrottleRequestState.set(createState(1)))
      .rejects.toThrow("No request state found");
  });

  it("does not retain state after a failed request", async () => {
    await expect(
      runInRequest(async () => {
        await authThrottleRequestState.set(createState(1));

        throw new Error("SYNTHETIC_REQUEST_FAILURE");
      }),
    ).rejects.toThrow("SYNTHETIC_REQUEST_FAILURE");

    await runInRequest(async () => {
      expect(await authThrottleRequestState.get()).toBeNull();
    });
  });


  it("isolates nested endpoints sharing one request state", async () => {
    const outer = createState(1);
    const inner = createState(2);

    await runInRequest(async () => {
      await authThrottleRequestState.set(outer);

      await runWithEndpointContext(
        createEndpoint(),
        async () => {
          expect(await authThrottleRequestState.get())
            .toBeNull();

          await authThrottleRequestState.set(inner);

          expect(await authThrottleRequestState.get())
            .toEqual(inner);

          await authThrottleRequestState.set(null);

          expect(await authThrottleRequestState.get())
            .toBeNull();
        },
      );

      expect(await authThrottleRequestState.get())
        .toEqual(outer);
    });
  });

  it("isolates 100 parallel endpoints in one request", async () => {
    const states = Array.from(
      { length: 100 },
      (_, index) => createState(index),
    );

    let ready = 0;
    let release!: () => void;

    const barrier = new Promise<void>(resolve => {
      release = resolve;
    });

    await runWithRequestState(new WeakMap(), async () => {
      const results = await Promise.all(
        states.map(state =>
          runWithEndpointContext(
            createEndpoint(),
            async () => {
              const initial =
                await authThrottleRequestState.get();

              await authThrottleRequestState.set(state);

              ready += 1;

              if (ready === states.length) {
                release();
              }

              await barrier;

              return {
                initial,
                final: await authThrottleRequestState.get(),
              };
            },
          ),
        ),
      );

      expect(ready).toBe(100);

      results.forEach((result, index) => {
        expect(result.initial).toBeNull();
        expect(result.final).toEqual(states[index]);
      });
    });
  });

  it("preserves outer state after a nested endpoint failure", async () => {
    const outer = createState(1);

    await runInRequest(async () => {
      await authThrottleRequestState.set(outer);

      await expect(
        runWithEndpointContext(
          createEndpoint(),
          async () => {
            await authThrottleRequestState.set(createState(2));

            throw new Error("SYNTHETIC_ENDPOINT_FAILURE");
          },
        ),
      ).rejects.toThrow("SYNTHETIC_ENDPOINT_FAILURE");

      expect(await authThrottleRequestState.get())
        .toEqual(outer);
    });
  });

  it("rejects reads without an endpoint context", async () => {
    await runWithRequestState(new WeakMap(), async () => {
      await expect(authThrottleRequestState.get())
        .rejects.toThrow("No auth context found");
    });
  });

  it("rejects writes without an endpoint context", async () => {
    await runWithRequestState(new WeakMap(), async () => {
      await expect(authThrottleRequestState.set(createState(1)))
        .rejects.toThrow("No auth context found");
    });
  });
});
