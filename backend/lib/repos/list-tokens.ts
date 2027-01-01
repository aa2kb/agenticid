import { repoTokens } from "@schema";
import { desc } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { ownTokens } from "./own-tokens";
import { shownToken } from "./shown-token";
import type { GitToken } from "./shown-token";

/** The caller's own Git tokens for a repository, newest first. */
export async function listTokens(who: Who, repoId: string): Promise<GitToken[]> {
  const { repo } = await openRepo(who, repoId);
  const rows = await db
    .select()
    .from(repoTokens)
    .where(ownTokens(who, repo.id))
    .orderBy(desc(repoTokens.createdAt), desc(repoTokens.id));
  return rows.map((row) => shownToken(row));
}
