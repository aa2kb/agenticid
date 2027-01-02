import { clerkClient } from "./clerk-client";

/** Creates an organization with the user as its admin; returns its id. */
export async function createOrganization(
  name: string,
  creatorClerkUserId: string,
): Promise<string> {
  const organization = await clerkClient().organizations.createOrganization({
    name,
    createdBy: creatorClerkUserId,
  });
  return organization.id;
}
