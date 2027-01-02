import { workspaces } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { Workspace } from "./workspaces";

/** The active workspaces linked to any of these organizations. */
export async function workspacesForOrgs(orgIds: string[]): Promise<Workspace[]> {
  if (orgIds.length === 0) return [];
  return db
    .select()
    .from(workspaces)
    .where(and(inArray(workspaces.clerkOrgId, orgIds), eq(workspaces.status, "active")));
}
