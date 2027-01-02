import type { verifyWebhook } from "@clerk/backend/webhooks";

import { deleteUser } from "../directory/delete-user";
import { putOrg } from "../directory/put-org";
import type { DirectoryChange } from "./directory-change";
import { membershipChange } from "./membership-change";
import { userChange } from "./user-change";
import { validDate } from "./valid-date";

/** A webhook message whose signature was checked. */
export type ClerkEvent = Awaited<ReturnType<typeof verifyWebhook>>;

/** What an event changes. "absent": a person Clerk does not know. "ignored": an event the directory does not follow. */
export async function changeForEvent(
  event: ClerkEvent,
  id: string,
): Promise<DirectoryChange | "absent" | "ignored"> {
  const at = validDate(event.timestamp);
  if (event.type === "user.deleted") return async (tx) => deleteUser(tx, id, at);
  if (event.type === "user.created" || event.type === "user.updated") return userChange(event.data);
  if (event.type === "organization.created" || event.type === "organization.updated") {
    const { name } = event.data;
    const clerkUpdatedAt = validDate(event.data.updated_at);
    return async (tx) => putOrg(tx, { id, name, clerkUpdatedAt, deletedAt: null });
  }
  if (event.type === "organization.deleted") {
    return async (tx) => putOrg(tx, { id, name: "", clerkUpdatedAt: at, deletedAt: at });
  }
  if (
    event.type === "organizationMembership.created" ||
    event.type === "organizationMembership.updated"
  ) {
    return membershipChange(event.data, null);
  }
  if (event.type === "organizationMembership.deleted") return membershipChange(event.data, at);
  return "ignored";
}
