/** Creating a repository. A new one is private to the identity that created it. */
import { repos } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import { changeRecord } from "./change-record";
import { getRepo } from "./get-repo";
import type { Who } from "./model";
import { newRepoFields } from "./new-repo-fields";
import type { RepoInput } from "./new-repo-fields";
import { repoStorage } from "./repo-storage";
import type { ApiRepo } from "./shown-repos";
import { storageFailed } from "./storage-failed";

const DEFAULT_BRANCH = "main";

const nameTaken = (): ApiProblemError =>
  new ApiProblemError(409, "name_taken", "You already have a repository with this name");

async function hasRepoNamed(who: Who, nameKey: string): Promise<boolean> {
  const found = await db
    .select({ id: repos.id })
    .from(repos)
    .where(
      and(
        eq(repos.workspaceId, who.workspaceId),
        eq(repos.ownerType, who.type),
        eq(repos.ownerId, who.id),
        eq(repos.nameKey, nameKey),
      ),
    )
    .limit(1);
  return found.length > 0;
}

/** Writes the row. The unique name can still be taken by a request at the same moment. */
async function insertRepo(who: Who, row: typeof repos.$inferInsert): Promise<void> {
  try {
    await db.insert(repos).values(row);
  } catch (error) {
    if (await hasRepoNamed(who, row.nameKey)) throw nameTaken();
    throw error;
  }
}

/** Creates an empty repository that only the caller can see. */
export async function createRepo(who: Who, origin: string, input: RepoInput): Promise<ApiRepo> {
  const { name, description } = newRepoFields(input);
  const storage = await repoStorage();
  const nameKey = name.toLowerCase();
  if (await hasRepoNamed(who, nameKey)) throw nameTaken();
  const id = newId("rp");
  const now = new Date();
  await insertRepo(who, {
    id,
    workspaceId: who.workspaceId,
    ownerType: who.type,
    ownerId: who.id,
    name,
    nameKey,
    description,
    defaultBranch: DEFAULT_BRANCH,
    createdAt: now,
    updatedAt: now,
  });
  try {
    await storage.create(id, {
      ...(description === "" ? {} : { description }),
      setDefaultBranch: DEFAULT_BRANCH,
    });
  } catch (error) {
    await db.delete(repos).where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, id)));
    throw storageFailed(error);
  }
  await atomic(changeRecord(who, { repoId: id, action: "repo.created" }, now));
  return getRepo(who, origin, id);
}
