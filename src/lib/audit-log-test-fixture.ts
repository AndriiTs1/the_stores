/**
 * Helpers of the opt-in AuditLog DEV database tests. Test-only: nothing in the application imports this file.
 */

/** Thrown at the end of a transaction that must leave nothing behind. */
export class Rollback extends Error {
  override name = "Rollback";
}

export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

/**
 * Poll until `probe` returns a value: waiting on an observed database state (a lock wait in pg_stat_activity),
 * not on a guess of how long something takes. Fails after `deadlineMs`.
 */
export async function waitUntil<T>(
  description: string,
  probe: () => Promise<T | null | undefined | false>,
  deadlineMs = 20000,
): Promise<T> {
  const deadline = Date.now() + deadlineMs;

  for (;;) {
    const value = await probe();

    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${description}`);

    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
