import { searchIndexes } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";
import { logFailure } from "../log-failure";
import type { IndexRow, IndexSource } from "./index-row";
import { instanceId } from "./instance-id";
import { registeredIndex } from "./registered-index";
import type { SearchBackend } from "./types";

const MAX_ERROR = 300;

async function registerLocal(source: IndexSource, now: Date): Promise<IndexRow> {
  const { workspaceId, kind, sourceId } = source;
  await db
    .insert(searchIndexes)
    .values({
      id: newId("si"),
      workspaceId,
      kind,
      sourceId,
      instance: instanceId(),
      signature: "",
      status: "pending",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  return registeredIndex(source);
}

async function buildInstance(
  source: IndexSource,
  row: IndexRow,
  backend: SearchBackend,
): Promise<void> {
  await backend.ensure(source.specFor(row.instance));
  if (row.signature === "") {
    await backend.sync(row.instance).catch(logFailure("Search sync was not started", "error"));
  }
}

const isServed = (row: IndexRow, source: IndexSource, backend: SearchBackend): boolean =>
  row.status === "ready" &&
  row.signature === source.signature &&
  (!backend.has || backend.has(row.instance));

/** An index of a backend that reads its sources at once: the instance is made here and is ready when this answers. */
export async function provisionLocal(
  source: IndexSource,
  found: IndexRow | undefined,
  backend: SearchBackend,
): Promise<IndexRow> {
  if (found && isServed(found, source, backend)) return found;
  const now = new Date();
  const row = found ?? (await registerLocal(source, now));
  const mine = eq(searchIndexes.id, row.id);
  try {
    await buildInstance(source, row, backend);
    await db
      .update(searchIndexes)
      .set({
        signature: source.signature,
        status: "ready",
        lastError: "",
        updatedAt: now,
        syncedAt: now,
      })
      .where(mine);
  } catch (error) {
    const lastError = (error instanceof Error ? error.message : "unknown").slice(0, MAX_ERROR);
    await db.update(searchIndexes).set({ status: "failed", lastError, updatedAt: now }).where(mine);
    throw error;
  }
  return registeredIndex(source);
}
