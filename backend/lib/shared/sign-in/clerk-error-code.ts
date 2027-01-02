import { isClerkAPIResponseError } from "@clerk/react/errors";

/** First Clerk error code (e.g. "form_identifier_not_found"), if any. */
export const clerkErrorCode = (error: unknown): string | undefined =>
  isClerkAPIResponseError(error) ? error.errors[0]?.code : undefined;
