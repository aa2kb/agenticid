/** Creating, listing and opening repositories. A new repository is private to the identity that created it. */
import { repoGrants, repos } from "@schema";
import { and, asc, eq, inArray } from "void/db";

import { APP_URL } from "@/lib/brand";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import { grantApplies, namesOf, openRepo, refKey, rolesFor } from "./access";
import type { RepoRow, Role, Who } from "./access";
import { repoStorage, storageFailed } from "./backend";
import { auditActor, eventInsert } from "./events";

export const REPO_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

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

export const cloneUrlOf = (origin: string, repo: { id: string; name: string }): string =>
  `${origin}/git/${repo.id}/${repo.name}.git`;
export const repoUrl = (repoId: string): string => `${APP_URL}/repositories/${repoId}`;

async function present(who: Who, origin: string, rows: RepoRow[]): Promise<ApiRepo[]> {
  if (rows.length === 0) return [];
  const [roles, names, grants] = await Promise.all([
    rolesFor(who, rows),
    namesOf(
      who.workspaceId,
      rows.map((r) => ({ type: r.ownerType, id: r.ownerId })),
    ),
    db
      .select({ repoId: repoGrants.repoId })
      .from(repoGrants)
      .where(eq(repoGrants.workspaceId, who.workspaceId)),
  ]);
  const shared = new Set(grants.map((g) => g.repoId));
  return rows.flatMap((r) => {
    const role = roles.get(r.id);
    if (!role) return [];
    return [
      {
        id: r.id,
        name: r.name,
        description: r.description,
        owner: {
          type: r.ownerType,
          id: r.ownerId,
          name: names.get(refKey({ type: r.ownerType, id: r.ownerId })) ?? "",
        },
        role,
        shared: shared.has(r.id),
        defaultBranch: r.defaultBranch,
        url: repoUrl(r.id),
        cloneUrl: cloneUrlOf(origin, r),
        createdAt: r.createdAt.getTime(),
        updatedAt: r.updatedAt.getTime(),
      },
    ];
  });
}

/** `mine`: the caller's own; `shared`: those others gave the caller access to; neither: both. */
export async function listRepos(
  who: Who,
  origin: string,
  scope?: "mine" | "shared",
): Promise<ApiRepo[]> {
  const inWorkspace = eq(repos.workspaceId, who.workspaceId);
  const mine =
    scope === "shared"
      ? []
      : await db
          .select()
          .from(repos)
          .where(and(inWorkspace, eq(repos.ownerType, who.type), eq(repos.ownerId, who.id)))
          .orderBy(asc(repos.nameKey), asc(repos.id));
  const shared =
    scope === "mine"
      ? []
      : (
          await db
            .select()
            .from(repos)
            .where(
              and(
                inWorkspace,
                inArray(
                  repos.id,
                  db
                    .select({ id: repoGrants.repoId })
                    .from(repoGrants)
                    .where(and(eq(repoGrants.workspaceId, who.workspaceId), grantApplies(who))),
                ),
              ),
            )
            .orderBy(asc(repos.nameKey), asc(repos.id))
        ).filter((r) => !(r.ownerType === who.type && r.ownerId === who.id));
  return present(who, origin, [...mine, ...shared]);
}

export async function getRepo(who: Who, origin: string, repoId: string): Promise<ApiRepo> {
  const { repo } = await openRepo(who, repoId);
  return (await present(who, origin, [repo]))[0]!;
}

const nameTaken = (): ApiProblem =>
  new ApiProblem(409, "name_taken", "You already have a repository with this name");

export async function createRepo(
  who: Who,
  origin: string,
  input: { name: string; description?: string | undefined },
): Promise<ApiRepo> {
  const name = input.name.trim();
  const description = (input.description ?? "").trim();
  if (!REPO_NAME.test(name) || name.toLowerCase().endsWith(".git")) {
    throw new ApiProblem(
      422,
      "invalid_name",
      "Use 1 to 100 letters, digits, dots, hyphens or underscores, starting with a letter or digit, without a .git ending",
    );
  }
  if (description.length > 500) {
    throw new ApiProblem(
      422,
      "invalid_description",
      "The description can be 500 characters at most",
    );
  }
  const storage = await repoStorage();
  const nameKey = name.toLowerCase();
  const sameName = and(
    eq(repos.workspaceId, who.workspaceId),
    eq(repos.ownerType, who.type),
    eq(repos.ownerId, who.id),
    eq(repos.nameKey, nameKey),
  );
  if ((await db.select({ id: repos.id }).from(repos).where(sameName).limit(1)).length > 0) {
    throw nameTaken();
  }
  const id = newId("rp");
  const now = new Date();
  try {
    await db.insert(repos).values({
      id,
      workspaceId: who.workspaceId,
      ownerType: who.type,
      ownerId: who.id,
      name,
      nameKey,
      description,
      defaultBranch: "main",
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if ((await db.select({ id: repos.id }).from(repos).where(sameName).limit(1)).length > 0) {
      throw nameTaken();
    }
    throw error;
  }
  try {
    await storage.create(id, { ...(description ? { description } : {}), setDefaultBranch: "main" });
  } catch (error) {
    await db.delete(repos).where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, id)));
    throw storageFailed(error);
  }
  await atomic([
    eventInsert(who, { repoId: id, action: "repo.created" }, now),
    auditEntry(auditActor(who), "repo.created", "repo", id, now),
  ]);
  return getRepo(who, origin, id);
}

/** What a person or agent needs to use native Git. The password is the caller's own token, created separately. */
export async function connection(who: Who, origin: string, repoId: string) {
  const { repo, role } = await openRepo(who, repoId);
  const cloneUrl = cloneUrlOf(origin, repo);
  return {
    cloneUrl,
    url: repoUrl(repo.id),
    defaultBranch: repo.defaultBranch,
    username: "git",
    password: "An AgenticID Git token for this repository (create one with `repos tokens create`)",
    tokenScopes: role === "read" ? ["read"] : ["read", "write"],
    commands: {
      clone: `git clone ${cloneUrl}`,
      cloneWithToken: `git -c credential.helper= -c credential.helper='!f() { echo username=git; echo "password=$AGENTICID_GIT_TOKEN"; }; f' clone ${cloneUrl}`,
    },
  };
}
