import { databaseGrants } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import type { DatabaseRow } from "./access";
import type { GrantRow } from "./grant-info";

/** Every grant on a database, oldest first. */
export async function loadGrants({ id, workspaceId }: DatabaseRow): Promise<GrantRow[]> {
  return db
    .select()
    .from(databaseGrants)
    .where(and(eq(databaseGrants.workspaceId, workspaceId), eq(databaseGrants.databaseId, id)))
    .orderBy(asc(databaseGrants.createdAt), asc(databaseGrants.id));
}
