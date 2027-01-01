import { users } from "@schema";
import { db, like } from "void/db";

/**
 * The members of a test organization, read from the test database: everyone whose Clerk ID is the
 * organization's with `user_` in place of `org_`, and a name after it.
 */
export async function memberClerkIds(orgId: string): Promise<string[]> {
  const people = await db
    .select({ id: users.clerkUserId })
    .from(users)
    .where(like(users.clerkUserId, `${orgId.replace("org_", "user_")}_%`));
  return people.flatMap(({ id }) => id ?? []);
}
