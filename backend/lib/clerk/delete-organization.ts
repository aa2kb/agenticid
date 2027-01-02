import { clerkClient } from "./clerk-client";

/** Deletes an organization in Clerk, with its memberships. */
export async function deleteOrganization(orgId: string): Promise<void> {
  await clerkClient().organizations.deleteOrganization(orgId);
}
