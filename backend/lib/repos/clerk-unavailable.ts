import { isClerkAPIResponseError } from "@clerk/backend/errors";

const REQUEST_TIMEOUT = 408;
/** Statuses that say "no answer" or "try again later". 0 is the SDK without a response. */
const TRANSIENT: ReadonlySet<number> = new Set([0, REQUEST_TIMEOUT, 429]);

/** Whether Clerk did not answer, or asked to try again later. Any other error is an answer, or a fault of ours. */
export function clerkUnavailable(error: unknown): boolean {
  if (isClerkAPIResponseError(error)) {
    // An SDK transport failure can carry an unexpected_error with no HTTP response, whatever its type says.
    const status: unknown = error.status;
    return typeof status === "number"
      ? TRANSIENT.has(status) || status >= 500
      : error.errors.some((detail) => detail.code === "unexpected_error");
  }
  return (
    error instanceof Error &&
    (["AbortError", "TimeoutError"].includes(error.name) ||
      /fetch failed|network error|connection (?:failed|reset)|ECONNRESET|ETIMEDOUT/i.test(
        error.message,
      ))
  );
}
