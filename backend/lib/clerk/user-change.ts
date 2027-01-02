import type { UserJSON } from "@clerk/backend";

import { findUser } from "../directory/find-user";
import { putUser } from "../directory/put-user";
import type { ClerkProfile } from "../directory/put-user";
import { currentProfile } from "./current-profile";
import type { DirectoryChange } from "./directory-change";
import { validDate } from "./valid-date";

/** The account as the event describes it. */
function eventProfile(account: UserJSON): ClerkProfile {
  const primary = account.email_addresses.find(({ id }) => id === account.primary_email_address_id);
  if (
    !primary?.email_address ||
    typeof account.banned !== "boolean" ||
    typeof account.locked !== "boolean"
  ) {
    throw new Error("Incomplete profile");
  }
  return {
    clerkUserId: account.id,
    email: primary.email_address.trim().toLowerCase(),
    verified: primary.verification?.status === "verified",
    firstName: account.first_name ?? "",
    lastName: account.last_name ?? "",
    banned: account.banned,
    locked: account.locked,
    clerkUpdatedAt: validDate(account.updated_at),
  };
}

/** Saves a created or changed account. "absent": Clerk does not know this person. */
export async function userChange(account: UserJSON): Promise<DirectoryChange | "absent"> {
  // Fetch a first observation before opening a transaction. Never provision a person from a test event.
  const known = await findUser(account.id);
  const profile = known ? eventProfile(account) : await currentProfile(account.id);
  if (profile === null) return "absent";
  return async (tx) => {
    await putUser(tx, profile);
  };
}
