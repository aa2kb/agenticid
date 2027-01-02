import { createClerkClient } from "@clerk/backend";
import type { User as RemoteUser, ClerkClient } from "@clerk/backend";
import { isClerkAPIResponseError } from "@clerk/backend/errors";

import { clerkKeys } from "./auth-config";
import type { ClerkProfile } from "./directory/put-user";

export function source(): ClerkClient {
  const { secretKey, publishableKey } = clerkKeys();
  return createClerkClient({ secretKey, publishableKey });
}

export function profile(user: RemoteUser): ClerkProfile {
  const primary = user.primaryEmailAddress;
  if (
    !primary?.emailAddress ||
    !user.updatedAt ||
    typeof user.banned !== "boolean" ||
    typeof user.locked !== "boolean"
  ) {
    throw new Error("Incomplete Clerk profile");
  }
  return {
    clerkUserId: user.id,
    email: primary.emailAddress.trim().toLowerCase(),
    verified: primary.verification?.status === "verified",
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    banned: user.banned,
    locked: user.locked,
    clerkUpdatedAt: new Date(user.updatedAt),
  };
}

export async function lookup<T extends { id: string }>(
  id: string,
  get: () => Promise<T>,
): Promise<T | null> {
  try {
    const result = await get();
    if (result.id !== id) throw new Error("Mismatched Clerk identity");
    return result;
  } catch (error) {
    if (
      isClerkAPIResponseError(error) &&
      error.status === 404 &&
      error.errors.some((e) => e.code === "resource_not_found")
    ) {
      return null;
    }
    throw error;
  }
}

export async function currentProfile(id: string): Promise<ClerkProfile | null> {
  const user = await lookup(id, () => source().users.getUser(id));
  return user && profile(user);
}
