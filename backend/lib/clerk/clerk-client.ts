import { createClerkClient } from "@clerk/backend";
import type { ClerkClient } from "@clerk/backend";

import { clerkKeys } from "../auth-config";

/** Clerk's Backend API, signed in as this app. */
export function clerkClient(): ClerkClient {
  const { secretKey, publishableKey } = clerkKeys();
  return createClerkClient({ secretKey, publishableKey });
}
