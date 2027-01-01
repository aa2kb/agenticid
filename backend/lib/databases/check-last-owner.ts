import { databaseGrants } from "@schema";
import { and, eq, ne } from "void/db";

import { db } from "@/server/database";

import type { GrantRow } from "./grant-info";
import { lastOwner } from "./last-owner";

/** Refuses to take away the only Owner grant of a database. A trigger refuses it as well, against races. */
export async function checkLastOwner({
  databaseId,
  id,
  role,
  workspaceId,
}: GrantRow): Promise<void> {
  if (role !== "owner") return;
  const isOtherOwner = and(
    eq(databaseGrants.workspaceId, workspaceId),
    eq(databaseGrants.databaseId, databaseId),
    eq(databaseGrants.role, "owner"),
    ne(databaseGrants.id, id),
  );
  if ((await db.$count(databaseGrants, isOtherOwner)) === 0) throw lastOwner();
}
