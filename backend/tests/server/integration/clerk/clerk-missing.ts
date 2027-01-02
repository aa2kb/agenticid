import { ClerkAPIResponseError } from "@clerk/backend/errors";

/** Clerk's answer for an id it does not have. */
export function clerkMissing(): ClerkAPIResponseError {
  return new ClerkAPIResponseError("missing", {
    status: 404,
    data: [{ code: "resource_not_found", message: "missing" }],
  });
}
