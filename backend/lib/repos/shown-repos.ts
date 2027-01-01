import { repoGrants } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import type { RepoRow, Role, Who } from "./model";
import { namesOf } from "./names-of";
import { ownerOf } from "./owner-of";
import { refKey } from "./ref-key";
import { repoLinks } from "./repo-links";
import { rolesFor } from "./roles-for";

export type ApiRepo = {
  id: string;
  name: string;
  description: string;
  owner: { type: "agent" | "user"; id: string; name: string };
  role: Role;
  shared: boolean;
  defaultBranch: string;
  url: string;
  cloneUrl: string;
  createdAt: number;
  updatedAt: number;
};

async function sharedRepoIds(workspaceId: string): Promise<Set<string>> {
  const grants = await db
    .select({ repoId: repoGrants.repoId })
    .from(repoGrants)
    .where(eq(repoGrants.workspaceId, workspaceId));
  return new Set(grants.map((grant) => grant.repoId));
}

/** These repositories as the API shows them to the caller. One that is closed to the caller is left out. */
export async function shownRepos(
  who: Who,
  origin: string,
  rows: readonly RepoRow[],
): Promise<ApiRepo[]> {
  if (rows.length === 0) return [];
  const [roles, names, shared] = await Promise.all([
    rolesFor(who, rows),
    namesOf(
      who.workspaceId,
      rows.map((repo) => ownerOf(repo)),
    ),
    sharedRepoIds(who.workspaceId),
  ]);
  return rows.flatMap((repo) => {
    const role = roles.get(repo.id);
    if (!role) return [];
    const owner = ownerOf(repo);
    return [
      {
        id: repo.id,
        name: repo.name,
        description: repo.description,
        owner: { ...owner, name: names.get(refKey(owner)) ?? "" },
        role,
        shared: shared.has(repo.id),
        defaultBranch: repo.defaultBranch,
        ...repoLinks(origin, repo),
        createdAt: repo.createdAt.getTime(),
        updatedAt: repo.updatedAt.getTime(),
      },
    ];
  });
}
