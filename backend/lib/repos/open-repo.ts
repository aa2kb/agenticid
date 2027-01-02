import { repos } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { Opened, Who } from "./model";
import { rolesFor } from "./roles-for";

/** The repository and the caller's role in it. A repository that is closed to the caller is "not found", like a missing one. */
export async function openRepo(who: Who, repoId: string): Promise<Opened> {
  const [repo] = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, repoId)))
    .limit(1);
  if (!repo) throw notFound();
  const roles = await rolesFor(who, [repo]);
  const role = roles.get(repo.id);
  if (!role) throw notFound();
  return { repo, role };
}
