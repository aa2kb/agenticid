import { apiKeys } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { Actor } from "./actor";
import type { KeyRow } from "./to-key-info";

/** A key of the caller's workspace, or the same 404 for an unknown id and one of another workspace. */
export async function findKey(actor: Actor, keyId: string): Promise<KeyRow> {
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.id, keyId)))
    .limit(1);
  if (!row) throw notFound();
  return row;
}
