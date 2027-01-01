import { repoGrants } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import type { GrantRow, RepoRow } from "./model";

/** Every grant of a repository, oldest first. */
export const grantRows = async (repo: RepoRow): Promise<GrantRow[]> =>
  db
    .select()
    .from(repoGrants)
    .where(and(eq(repoGrants.workspaceId, repo.workspaceId), eq(repoGrants.repoId, repo.id)))
    .orderBy(asc(repoGrants.createdAt), asc(repoGrants.id));
