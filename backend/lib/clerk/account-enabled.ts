import { clerkClient } from "./clerk-client";

/** Membership alone can outlive an account ban. Read the exact identity, never an email lookup. */
export async function accountEnabled(clerkUserId: string): Promise<boolean> {
  const { id, banned } = await clerkClient().users.getUser(clerkUserId);
  return id === clerkUserId && typeof banned === "boolean" && !banned;
}
