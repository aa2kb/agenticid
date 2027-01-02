import { clerkMemberships } from "@schema";
import { db } from "void/db";

/** When each stored membership ended, by its id; null while it is open. */
export async function membershipEnds(): Promise<Record<string, number | null>> {
  const rows = await db.select().from(clerkMemberships);
  return Object.fromEntries(rows.map((row) => [row.id, row.deletedAt?.getTime() ?? null]));
}
