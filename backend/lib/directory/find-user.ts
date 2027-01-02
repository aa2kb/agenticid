import { users } from "@schema";
import type { User } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

/** The user of a Clerk id, deleted and banned ones included. */
export async function findUser(clerkUserId: string): Promise<User | undefined> {
  const [row] = await db.select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1);
  return row;
}
