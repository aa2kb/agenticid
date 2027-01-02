import type { User } from "@clerk/backend";

import type { ClerkProfile } from "../directory/put-user";

/** The fields of a Clerk account that the directory keeps. */
export function clerkProfile(user: User): ClerkProfile {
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
