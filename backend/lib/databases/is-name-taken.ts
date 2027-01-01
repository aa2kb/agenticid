import { databases } from "@schema";
import { and, eq, ne } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./access";

type Place = {
  scopeKey: string;
  /** The database that may keep its own name. */ exceptId?: string;
};

/** Whether another active database of the same agent or team already has this name, in any case. */
export async function isNameTaken(
  { workspaceId }: Who,
  name: string,
  { exceptId, scopeKey }: Place,
): Promise<boolean> {
  const sameName = and(
    eq(databases.workspaceId, workspaceId),
    eq(databases.scopeKey, scopeKey),
    eq(databases.nameKey, name.toLowerCase()),
    eq(databases.status, "active"),
    exceptId === undefined ? undefined : ne(databases.id, exceptId),
  );
  const found = await db.select({ id: databases.id }).from(databases).where(sameName).limit(1);
  return found.length > 0;
}
