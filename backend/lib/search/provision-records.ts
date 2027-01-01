import { searchIndexes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";
import { findIndex } from "./find-index";
import { CONNECTED, RECORDS } from "./index-row";
import type { IndexRow, IndexSource } from "./index-row";
import { instanceId } from "./instance-id";
import { prepareLocalIndex } from "./prepare-local-index";

type FreshRecords = Omit<IndexRow, "id" | "workspaceId" | "kind" | "sourceId" | "createdAt">;

/** A records index made any other way gets a new instance and is filled from the start. */
function freshRecords(source: IndexSource, found: IndexRow | undefined): FreshRecords {
  const instance = instanceId();
  const previous = found?.signature.startsWith(CONNECTED) ? { previous: found.instance } : {};
  return {
    signature: RECORDS,
    status: "pending",
    instance,
    spec: JSON.stringify({ ...source.specFor(instance), ...previous }),
    updatedAt: new Date(),
    sweptAt: null,
    syncedAt: null,
    lastError: "",
    filledAt: null,
    fillAfter: "",
    verifyPage: 0,
    sweepAfter: "",
  };
}

async function registerRecords(
  source: IndexSource,
  found: IndexRow | undefined,
): Promise<IndexRow> {
  const next = freshRecords(source, found);
  if (found) {
    await db
      .update(searchIndexes)
      .set(next)
      .where(and(eq(searchIndexes.id, found.id), eq(searchIndexes.instance, found.instance)));
  } else {
    const { workspaceId, kind, sourceId } = source;
    await db
      .insert(searchIndexes)
      .values({ id: newId("si"), workspaceId, kind, sourceId, createdAt: next.updatedAt, ...next })
      .onConflictDoNothing();
  }
  const row = await findIndex(source);
  if (row?.signature !== RECORDS) throw new Error("Records registry changed");
  return row;
}

/** The registry row of a workspace's records index, which the background job fills itself (records.ts). */
export async function provisionRecords(
  source: IndexSource,
  found: IndexRow | undefined,
): Promise<IndexRow> {
  const row = found?.signature === RECORDS ? found : await registerRecords(source, found);
  if (row.status !== "ready") await prepareLocalIndex(source.specFor(row.instance));
  return row;
}
