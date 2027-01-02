import { databaseGrants } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { DatabaseRow } from "./access";
import type { GrantRow } from "./grant-info";

/** One stored grant on a database; the 404 when it does not exist. */
export async function findGrant(
  { id: databaseId, workspaceId }: DatabaseRow,
  grantId: string,
): Promise<GrantRow> {
  const isGrant = and(
    eq(databaseGrants.workspaceId, workspaceId),
    eq(databaseGrants.databaseId, databaseId),
    eq(databaseGrants.id, grantId),
  );
  const [grant] = await db.select().from(databaseGrants).where(isGrant).limit(1);
  if (!grant) throw notFound();
  return grant;
}
