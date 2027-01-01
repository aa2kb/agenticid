import { repoGrants, repos } from "@schema";
import { and, asc, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { grantApplies } from "./grant-applies";
import { isOwner } from "./is-owner";
import type { RepoRow, Who } from "./model";
import { shownRepos } from "./shown-repos";
import type { ApiRepo } from "./shown-repos";

const ownRepos = async (who: Who): Promise<RepoRow[]> =>
  db
    .select()
    .from(repos)
    .where(
      and(
        eq(repos.workspaceId, who.workspaceId),
        eq(repos.ownerType, who.type),
        eq(repos.ownerId, who.id),
      ),
    )
    .orderBy(asc(repos.nameKey), asc(repos.id));

async function sharedRepos(who: Who): Promise<RepoRow[]> {
  const granted = db
    .select({ id: repoGrants.repoId })
    .from(repoGrants)
    .where(and(eq(repoGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const rows = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), inArray(repos.id, granted)))
    .orderBy(asc(repos.nameKey), asc(repos.id));
  return rows.filter((repo) => !isOwner(who, repo));
}

/** `mine`: the caller's own; `shared`: those others gave the caller access to; neither: both. */
export async function listRepos(
  who: Who,
  origin: string,
  scope?: "mine" | "shared",
): Promise<ApiRepo[]> {
  const mine = scope === "shared" ? [] : await ownRepos(who);
  const shared = scope === "mine" ? [] : await sharedRepos(who);
  return shownRepos(who, origin, [...mine, ...shared]);
}
