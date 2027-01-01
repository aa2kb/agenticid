/**
 * The loaded Clerk instance (clerk-js sets window.Clerk once ClerkProvider has loaded it) and error text.
 * Every Clerk call in the app goes through backend/lib/shared/auth-client.ts; this file only reaches the instance.
 */
import { isClerkAPIResponseError } from "@clerk/react/errors";
import type { LoadedClerk } from "@clerk/shared/types";

export function clerkOrNull(): LoadedClerk | null {
  const clerk = (globalThis as { Clerk?: LoadedClerk }).Clerk;
  return clerk?.loaded ? clerk : null;
}

const LOAD_WAIT_MS = 10_000;

/** The loaded instance; waits while clerk-js is still loading (the sign-in form shows before it is ready). */
export async function clerk(): Promise<LoadedClerk> {
  for (let waited = 0; waited < LOAD_WAIT_MS; waited += 50) {
    const instance = clerkOrNull();
    if (instance) return instance;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Sign-in could not load. Check your connection and try again.");
}

/** Does nothing any more: a token always waits for clerk-js. Kept until the console stops calling it. */
export function expectClerk(): void {
  // Nothing to remember: getSessionToken always waits.
}

/**
 * The current session token for `Authorization: Bearer`, or null when signed out. On a fresh page load a file
 * preview can start before clerk-js has loaded, so this waits for it and fails when Clerk never loads.
 */
export async function getSessionToken(): Promise<string | null> {
  const instance = await clerk();
  return (await instance.session?.getToken()) ?? null;
}

/** Clerk's own message for an API error, else a generic one. */
export function clerkErrorMessage(error: unknown): string {
  if (isClerkAPIResponseError(error)) {
    const first = error.errors[0];
    return first?.longMessage || first?.message || "Something went wrong. Try again.";
  }
  return error instanceof Error && error.message
    ? error.message
    : "Something went wrong. Try again.";
}

/** First Clerk error code (e.g. "form_identifier_not_found"), if any. */
export function clerkErrorCode(error: unknown): string | undefined {
  return isClerkAPIResponseError(error) ? error.errors[0]?.code : undefined;
}
