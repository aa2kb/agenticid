import { repoGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { atLeast } from "./at-least";
import { grantApplies } from "./grant-applies";
import { isOwner } from "./is-owner";
import type { RepoRow, Role, Who } from "./model";

/** What the caller may do with each of these repositories, by repository id. One without an entry is closed to the caller. */
export async function rolesFor(who: Who, rows: readonly RepoRow[]): Promise<Map<string, Role>> {
  const roles = new Map<string, Role>();
  if (rows.length === 0) return roles;
  const grants = await db
    .select({ repoId: repoGrants.repoId, role: repoGrants.role })
    .from(repoGrants)
    .where(and(eq(repoGrants.workspaceId, who.workspaceId), grantApplies(who)));
  for (const { repoId, role } of grants) {
    const held = roles.get(repoId);
    if (held === undefined || !atLeast(held, role)) roles.set(repoId, role);
  }
  for (const repo of rows) if (isOwner(who, repo)) roles.set(repo.id, "owner");
  return roles;
}
