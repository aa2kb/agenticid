import { repoGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { GrantRow, RepoRow } from "./model";

/** One grant of this repository, or "not found". */
export async function findGrant(repo: RepoRow, grantId: string): Promise<GrantRow> {
  const [grant] = await db
    .select()
    .from(repoGrants)
    .where(
      and(
        eq(repoGrants.workspaceId, repo.workspaceId),
        eq(repoGrants.repoId, repo.id),
        eq(repoGrants.id, grantId),
      ),
    )
    .limit(1);
  if (!grant) throw notFound();
  return grant;
}
