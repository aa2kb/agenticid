import { users } from "@schema";
import { eq } from "void/db";

import type { DirectoryTx } from "./directory-write";
import { revokeRepoTokens } from "./revoke-repo-tokens";

/** Mark a user as deleted in Clerk, unless Clerk changed them after that moment. */
export async function deleteUser(tx: DirectoryTx, clerkUserId: string, at: Date): Promise<void> {
  const [row] = await tx.select().from(users).where(eq(users.clerkUserId, clerkUserId));
  if (!row || row.deletedAt || (row.clerkUpdatedAt && row.clerkUpdatedAt > at)) return;
  await tx
    .update(users)
    .set({ deletedAt: at, clerkUpdatedAt: at, updatedAt: new Date() })
    .where(eq(users.id, row.id));
  await revokeRepoTokens(tx, at, { userId: row.id });
}
