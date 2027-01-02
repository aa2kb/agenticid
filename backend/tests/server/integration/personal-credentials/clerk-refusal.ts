import { ClerkAPIResponseError } from "@clerk/backend/errors";

type Detail = { code: string; message: string };

/** An error answer of Clerk's API. */
export function clerkRefusal(status: number, ...data: Detail[]): ClerkAPIResponseError {
  return new ClerkAPIResponseError("Clerk refused", { status, data });
}
