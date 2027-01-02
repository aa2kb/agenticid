import type { ClerkProfile } from "../directory/put-user";
import { clerkClient } from "./clerk-client";
import { clerkProfile } from "./clerk-profile";
import { findInClerk } from "./find-in-clerk";

/** What Clerk knows about a person right now. Null when the account does not exist. */
export async function currentProfile(clerkUserId: string): Promise<ClerkProfile | null> {
  const user = await findInClerk(clerkUserId, async () => clerkClient().users.getUser(clerkUserId));
  return user && clerkProfile(user);
}
