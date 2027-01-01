/** PostgreSQL triggers queue keys in the transaction. Only this job contacts the index. */
import { searchIndexes, searchItems, searchOutbox } from "@schema";
import { and, asc, eq, lte, sql } from "void/db";

import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { connectedFor } from "./connected-for";
import { currentText } from "./current";
import { recordRevision, ensureRecordsIndex, RECORDS } from "./indexes";
import type { IndexRow } from "./indexes";
import { RECORDS_PAGE, seedRecords } from "./seed-records";
import type { SyncReport } from "./sync";
import type { IndexSpec, RecordItems, SearchBackend } from "./types";

type Task = typeof searchOutbox.$inferSelect;
const keyOf = (t: Task) =>
  and(
    eq(searchOutbox.workspaceId, t.workspaceId),
    eq(searchOutbox.source, "records"),
    eq(searchOutbox.itemKey, t.itemKey),
    eq(searchOutbox.seq, t.seq),
  );
const owner = (r: IndexRow) =>
  and(
    eq(searchIndexes.id, r.id),
    eq(searchIndexes.workspaceId, r.workspaceId),
    eq(searchIndexes.instance, r.instance),
    eq(searchIndexes.signature, RECORDS),
  );
const itemKey = (row: IndexRow, key: string) =>
  and(eq(searchItems.indexId, row.id), eq(searchItems.itemKey, key));
const missing = (err: unknown) => err instanceof Error && /not found|\b404\b/i.test(err.message);

async function reconcile(row: IndexRow, items: RecordItems, now: number): Promise<number> {
  // Recover uploads whose acknowledgement was lost, including an intervening delete.
  const page = row.verifyPage + 1;
  const { result } = await items.list({ page, per_page: RECORDS_PAGE, source: "builtin" });
  for (const item of result) {
    const match = /^((?:task|agent|database|event|list|message)__[a-zA-Z0-9_.-]+)\.md$/.exec(
      item.key,
    );
    if (!match) throw new Error("Unexpected record key");
    const key = match[1]!;
    const [known] = await db.select().from(searchItems).where(itemKey(row, key));
    if (known?.itemId === item.id && item.status === "completed") continue;
    await db.transaction(async (tx) => {
      await tx
        .insert(searchItems)
        .values({ indexId: row.id, itemKey: key, itemId: item.id, hash: "", sentAt: now })
        .onConflictDoNothing();
      await tx
        .insert(searchOutbox)
        .values({ workspaceId: row.workspaceId, itemKey: key, source: "records", createdAt: now })
        .onConflictDoNothing();
    });
  }
  return result.length < RECORDS_PAGE ? 0 : page;
}

async function deliver(
  row: IndexRow,
  items: RecordItems,
  task: Task,
  doc: { text: string; updated: number } | undefined,
  now: number,
): Promise<void> {
  const key = task.itemKey;
  const name = `${key}.md`;
  const [stored] = await db.select().from(searchItems).where(itemKey(row, key));
  const ack = () => db.delete(searchOutbox).where(keyOf(task));
  const wait = () =>
    db
      .update(searchOutbox)
      .set({ nextAttemptAt: now + 30_000 })
      .where(keyOf(task));
  const hash = doc ? await recordRevision(row.instance, key, doc) : "";
  if (stored) {
    const matching = doc && (stored.hash === hash || stored.hash === `pending:${hash}`);
    // A successful upload to an existing key may still serve the previous document.
    // Deletion itself is asynchronous. Keep the receipt until the old item is gone.
    try {
      const info = await items.get(stored.itemId).info();
      if (info.key !== name) throw new Error("Mismatched item");
      if (matching && info.status === "completed") {
        await db.update(searchItems).set({ hash }).where(itemKey(row, key));
        await ack();
        return;
      }
      if (matching && (info.status === "queued" || info.status === "running")) {
        await wait();
        return;
      }
      if (stored.hash !== "removing" || now - stored.sentAt > 600_000) {
        await items.delete(stored.itemId);
        await db
          .update(searchItems)
          .set({ hash: "removing", sentAt: now })
          .where(itemKey(row, key));
      }
      await wait();
      return;
    } catch (error) {
      if (!missing(error)) throw error;
      await db.delete(searchItems).where(itemKey(row, key));
    }
  }
  if (!doc) {
    await ack();
    return;
  }
  const result = await items.upload(name, `# ${doc.text.replace("\n", "\n\n")}`, {
    metadata: { kind: key.split("__")[0]!, updated: String(doc.updated), revision: hash },
  });
  if (!result.id || result.key !== name) throw new Error("Invalid upload receipt");
  const value = { itemId: result.id, hash: `pending:${hash}`, sentAt: now };
  await db
    .insert(searchItems)
    .values({ indexId: row.id, itemKey: key, ...value })
    .onConflictDoUpdate({ target: [searchItems.indexId, searchItems.itemKey], set: value });
  await wait();
}

async function drain(row: IndexRow, backend: SearchBackend, now: number, report: SyncReport) {
  const spec = JSON.parse(row.spec) as IndexSpec;
  if (
    spec.kind !== "records" ||
    spec.instance !== row.instance ||
    spec.workspaceId !== row.workspaceId
  ) {
    throw new Error("Wrong workspace");
  }
  if (row.status === "pending") {
    await backend.ensure(spec);
    await db.update(searchIndexes).set({ status: "building" }).where(owner(row));
    report.created++;
  }
  const items = backend.records!(row.instance);
  const queue = and(
    eq(searchOutbox.workspaceId, row.workspaceId),
    eq(searchOutbox.source, "records"),
  );
  const sweep = row.filledAt && now - (row.syncedAt?.getTime() ?? 0) >= 3_600_000;
  const page = !row.filledAt || sweep ? await seedRecords(row, now) : undefined;
  const changes = await db
    .select()
    .from(searchOutbox)
    .where(and(queue, lte(searchOutbox.nextAttemptAt, now)))
    .orderBy(asc(searchOutbox.nextAttemptAt), asc(searchOutbox.itemKey))
    .limit(20);
  const live = await currentText(
    spec,
    changes.map((t) => t.itemKey),
  );
  let error = "";
  for (const task of changes) {
    try {
      await deliver(row, items, task, live.get(task.itemKey), now);
    } catch (error_) {
      error = `Record indexing will retry: ${errorKind(error_)}`;
      report.failed++;
      await db
        .update(searchOutbox)
        .set({
          attempts: task.attempts + 1,
          lastError: error,
          nextAttemptAt: now + Math.min(3_600_000, 60_000 * 2 ** Math.min(6, task.attempts)),
        })
        .where(keyOf(task));
    }
  }
  const verifyPage = sweep ? await reconcile(row, items, now) : row.verifyPage;
  const update: Partial<IndexRow> = { lastError: error, verifyPage };
  if (page && !row.filledAt) {
    update.fillAfter = page.last;
    if (page.end && (await db.select().from(searchOutbox).where(queue).limit(1)).length === 0) {
      update.status = "ready";
      update.filledAt = update.syncedAt = new Date(now);
      report.ready++;
    }
  } else if (page) {
    update.sweepAfter = page.end ? "" : page.last;
    if (page.end) update.syncedAt = new Date(now);
  }
  await db.update(searchIndexes).set(update).where(owner(row));
}

export async function sendRecords(backend: SearchBackend, now: number, report: SyncReport) {
  const indexes = await db
    .select()
    .from(searchIndexes)
    .where(and(eq(searchIndexes.kind, "records"), eq(searchIndexes.sourceId, "")))
    .orderBy(sql`${searchIndexes.sweptAt} ASC NULLS FIRST`, asc(searchIndexes.id));
  let count = 0;
  for (const existing of indexes) {
    if (!connectedFor(existing.workspaceId)) continue;
    if (++count > 6) break;
    const row =
      existing.signature === RECORDS ? existing : await ensureRecordsIndex(existing.workspaceId);
    if (row.signature !== RECORDS) continue;
    const lease = await db
      .update(searchIndexes)
      .set({ sweptAt: new Date(now) })
      .where(
        and(
          owner(row),
          sql`(${searchIndexes.sweptAt} IS NULL OR ${searchIndexes.sweptAt} <= ${now - 50_000})`,
        ),
      )
      .returning({ id: searchIndexes.id });
    if (lease.length === 0) continue;
    try {
      await drain(row, backend, now, report);
    } catch (error) {
      report.failed++;
      const lastError = `Record sync will retry: ${errorKind(error)}`;
      await db.update(searchIndexes).set({ lastError }).where(owner(row));
    }
  }
}
