import { repoTokens } from "@schema";
import { and, eq, isNull } from "void/db";

import type { DirectoryTx } from "./directory-write";

/** Whose tokens end: one person's, in one workspace or all, or everyone's in a workspace. */
type Holder =
  | { userId: string; workspaceId?: string }
  | { userId?: undefined; workspaceId: string };

/** End the open repo tokens of people who lost their access. Agents' own tokens stay. */
export async function revokeRepoTokens(
  tx: DirectoryTx,
  at: Date,
  { userId, workspaceId }: Holder,
): Promise<void> {
  await tx
    .update(repoTokens)
    .set({ revokedAt: at })
    .where(
      and(
        eq(repoTokens.ownerType, "user"),
        isNull(repoTokens.revokedAt),
        userId === undefined ? undefined : eq(repoTokens.ownerId, userId),
        workspaceId === undefined ? undefined : eq(repoTokens.workspaceId, workspaceId),
      ),
    );
}
