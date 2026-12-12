/**
 * Serializes cart mutations within a single client instance.
 * A rejected mutation must not prevent subsequent mutations.
 */
export function createCartUpdateQueue() {
  let tail: Promise<void> = Promise.resolve();

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = tail.then(operation);

    tail = result.then(
      () => undefined,
      () => undefined,
    );

    return result;
  }

  return { enqueue };
}
