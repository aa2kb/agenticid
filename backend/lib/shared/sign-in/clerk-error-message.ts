import { isClerkAPIResponseError } from "@clerk/react/errors";

const UNKNOWN = "Something went wrong. Try again.";

/** Clerk's own message for an API error, else a generic one. */
export function clerkErrorMessage(error: unknown): string {
  if (isClerkAPIResponseError(error)) {
    const [first] = error.errors;
    return [first?.longMessage, first?.message].find(Boolean) ?? UNKNOWN;
  }
  return error instanceof Error && error.message ? error.message : UNKNOWN;
}
