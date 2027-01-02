type Deferred = { promise: Promise<void>; resolve: () => void };

/** A promise that settles when the test says so. */
export function deferred(): Deferred {
  const settle: { resolve?: () => void } = {};
  const promise = new Promise<void>((resolve) => {
    settle.resolve = resolve;
  });
  return { promise, resolve: () => settle.resolve?.() };
}
