import { searchIndexes } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";
import { logger } from "void/log";

import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { connectedFor } from "./connected-for";
import { followIndex } from "./follow-index";
import type { ConnectedRun } from "./follow-index";
import type { IndexRow } from "./index-row";

/** The registry keeps at most this much of an error. */
const MESSAGE_LENGTH = 300;

const messageOf = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).slice(0, MESSAGE_LENGTH);

/** A catalog edit while a job is running must win over the old job's result. */
const unchanged = (row: IndexRow): SQL | undefined =>
  and(
    eq(searchIndexes.id, row.id),
    eq(searchIndexes.instance, row.instance),
    eq(searchIndexes.signature, row.signature),
    eq(searchIndexes.updatedAt, row.updatedAt),
  );

/** `updatedAt` stays: it says when the definition changed (renew-checked.ts throttles the catalog read by it). */
async function noteLook(row: IndexRow, change: Partial<IndexRow>, now: number): Promise<void> {
  await db
    .update(searchIndexes)
    .set({ ...change, sweptAt: new Date(now), updatedAt: row.updatedAt })
    .where(unchanged(row));
}

/** Without its mark the built-in matcher takes the source over; a return to connected search gets a new instance. */
async function stopSync(row: IndexRow, { connected, now, report }: ConnectedRun): Promise<void> {
  await connected.pause(row.instance);
  await db
    .update(searchIndexes)
    .set({
      signature: "",
      spec: "",
      status: "ready",
      lastError: "",
      syncedAt: null,
      sweptAt: null,
      updatedAt: new Date(now),
    })
    .where(unchanged(row));
  report.stopped += 1;
}

/** Looks after one index and notes the outcome on its row. Returns false when it was not its turn, so nothing was asked. */
export async function followRow(row: IndexRow, run: ConnectedRun): Promise<boolean> {
  try {
    if (!connectedFor(row.workspaceId)) {
      await stopSync(row, run);
      return true;
    }
    const change = await followIndex(row, run);
    if (!change) return false;
    await noteLook(row, change, run.now);
  } catch (error) {
    run.report.failed += 1;
    logger.error("Search could not follow an index", {
      instance: row.instance,
      error: errorKind(error),
    });
    await noteLook(row, { lastError: messageOf(error) }, run.now);
  }
  return true;
}
