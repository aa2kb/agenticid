import { LIMITS } from "@/lib/databases/fields";

/**
 * The shared timeline of a row: comments and activity in one list, with counts for All / Comments / Activity. Activity
 * is written by the service in the same D1 transaction as the change and never edited. A comment keeps its author and
 * time; its author edits it, its author or an Owner removes it (the text disappears, an activity entry says who).
 */
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { atLeast, can, need, openDatabase } from "./access";
import type { Who } from "./access";
import { activeTable, invalid, loadCatalog, run } from "./catalog";
import { ready, recordEvent } from "./databases";
import type { Ready } from "./databases";
import type { Row } from "./store";

export type TimelineEntry =
  | {
      id: string;
      kind: "comment";
      author: string;
      body: string;
      createdAt: number;
      editedAt: number | null;
    }
  | {
      id: string;
      kind: "activity";
      action: string;
      actor: string;
      createdAt: number;
      changes: unknown[];
    };
export type TimelineCounts = { all: number; comments: number; activity: number };
export type TimelinePage = {
  entries: TimelineEntry[];
  counts: TimelineCounts;
  next: string | null;
};
export type ApiComment = {
  id: string;
  tableKey: string;
  rowId: string;
  author: string;
  body: string;
  createdAt: number;
  editedAt: number | null;
};

const present = (row: Row): TimelineEntry =>
  row.kind === "comment"
    ? {
        id: String(row.id),
        kind: "comment",
        author: String(row.actor_id),
        body: String(row.body),
        createdAt: Number(row.created_at),
        editedAt: row.edited_at === null ? null : Number(row.edited_at),
      }
    : {
        id: String(row.id),
        kind: "activity",
        action: String(row.action),
        actor: String(row.actor_id),
        createdAt: Number(row.created_at),
        changes: JSON.parse(String(row.changes_json)) as unknown[],
      };

/** The record reference of a row that exists (archived rows keep their timeline). */
async function refOf(r: Ready, tableKey: string, rowId: string): Promise<string> {
  const catalog = await loadCatalog(r);
  activeTable(catalog, tableKey);
  const [ref] = (
    await run(r, [
      {
        sql: `SELECT "id" FROM "record_refs" WHERE "table_key" = ? AND "row_id" = ?`,
        params: [tableKey, rowId],
      },
    ])
  )[0]!;
  if (!ref) throw notFound();
  return String(ref.id);
}

export async function timeline(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
  query: {
    filter?: "all" | "comments" | "activity" | undefined;
    limit?: number | undefined;
    cursor?: string | undefined;
  } = {},
): Promise<TimelinePage> {
  const r = await ready(await openDatabase(who, databaseId));
  const refId = await refOf(r, tableKey, rowId);
  const filter = query.filter ?? "all";
  const limit = Math.min(Math.max(query.limit ?? LIMITS.pageDefault, 1), LIMITS.pageMax);
  const where = [`"record_ref_id" = ?`, `NOT ("kind" = 'comment' AND "removed_at" IS NOT NULL)`];
  const params: (string | number | null)[] = [refId];
  if (filter !== "all") {
    where.push(`"kind" = ?`);
    params.push(filter === "comments" ? "comment" : "activity");
  }
  if (query.cursor) {
    const [at, id] = decodeCursor(query.cursor);
    where.push(`("created_at" > ? OR ("created_at" = ? AND "id" > ?))`);
    params.push(at, at, id);
  }
  const [rows, counts] = await run(r, [
    {
      sql: `SELECT * FROM "record_timeline" WHERE ${where.join(" AND ")} ORDER BY "created_at" ASC, "id" ASC LIMIT ${limit + 1}`,
      params,
    },
    {
      sql: `SELECT COALESCE(SUM("kind" = 'comment' AND "removed_at" IS NULL), 0) AS comments, COALESCE(SUM("kind" = 'activity'), 0) AS activity FROM "record_timeline" WHERE "record_ref_id" = ?`,
      params: [refId],
    },
  ]);
  const page = rows!.slice(0, limit);
  const last = page.at(-1);
  const c = counts![0]!;
  return {
    entries: page.map(present),
    counts: {
      all: Number(c.comments) + Number(c.activity),
      comments: Number(c.comments),
      activity: Number(c.activity),
    },
    next:
      rows!.length > limit && last ? encodeCursor(Number(last.created_at), String(last.id)) : null,
  };
}

const encodeCursor = (at: number, id: string) =>
  btoa(`${at}|${id}`).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
function decodeCursor(text: string): [number, string] {
  try {
    const [at, id] = atob(text.replaceAll("-", "+").replaceAll("_", "/")).split("|");
    if (at && id && Number.isFinite(Number(at))) return [Number(at), id];
  } catch {
    // falls through
  }
  throw new ApiProblem(400, "invalid_cursor", "The cursor is not valid. Start from the first page");
}

function cleanBody(body: string): string {
  const text = body.trim();
  if (!text) throw invalid("body: a comment cannot be empty", "invalid_value");
  if (text.length > LIMITS.commentMax) {
    throw invalid(`body: at most ${LIMITS.commentMax} characters`, "invalid_value");
  }
  return text;
}

const activity = (refId: string, action: string, who: Who, changes: unknown, at: number) => ({
  sql: `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "changes_json", "created_at") VALUES (?, ?, 'activity', ?, 'agent', ?, '', ?, ?)`,
  params: [newId("tl"), refId, action, who.agentId, JSON.stringify(changes), at],
});

export async function addComment(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
  input: { body: string },
): Promise<ApiComment> {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "commenter", "Commenting");
  const r = await ready(opened);
  const refId = await refOf(r, tableKey, rowId);
  const body = cleanBody(input.body);
  const id = newId("cm");
  const at = Date.now();
  await run(r, [
    {
      sql: `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "created_at") VALUES (?, ?, 'comment', 'comment', 'agent', ?, ?, ?)`,
      params: [id, refId, who.agentId, body, at],
    },
  ]);
  await recordEvent(who, { databaseId, action: "comment.added", tableKey, recordId: rowId });
  return { id, tableKey, rowId, author: who.agentId, body, createdAt: at, editedAt: null };
}

async function findComment(
  r: Ready,
  commentId: string,
): Promise<ApiComment & { refId: string; removed: boolean }> {
  const [row] = (
    await run(r, [
      {
        sql: `SELECT t.*, f."table_key" AS table_key, f."row_id" AS row_id FROM "record_timeline" t JOIN "record_refs" f ON f."id" = t."record_ref_id" WHERE t."id" = ? AND t."kind" = 'comment'`,
        params: [commentId],
      },
    ])
  )[0]!;
  if (!row) throw notFound();
  return {
    id: String(row.id),
    refId: String(row.record_ref_id),
    tableKey: String(row.table_key),
    rowId: String(row.row_id),
    author: String(row.actor_id),
    body: String(row.body),
    createdAt: Number(row.created_at),
    editedAt: row.edited_at === null ? null : Number(row.edited_at),
    removed: row.removed_at !== null,
  };
}

export async function getComment(
  who: Who,
  databaseId: string,
  commentId: string,
): Promise<ApiComment> {
  const r = await ready(await openDatabase(who, databaseId));
  const { refId: _ref, removed, ...comment } = await findComment(r, commentId);
  void _ref;
  if (removed) throw notFound();
  return comment;
}

export async function editComment(
  who: Who,
  databaseId: string,
  commentId: string,
  input: { body: string },
): Promise<ApiComment> {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "commenter", "Editing a comment");
  const r = await ready(opened);
  const found = await findComment(r, commentId);
  if (found.removed) throw notFound();
  if (found.author !== who.agentId) {
    throw new ApiProblem(403, "forbidden", "Only the author can edit a comment");
  }
  const body = cleanBody(input.body);
  const at = Date.now();
  await run(r, [
    {
      sql: `UPDATE "record_timeline" SET "body" = ?, "edited_at" = ? WHERE "id" = ? AND "kind" = 'comment' AND "removed_at" IS NULL`,
      params: [body, at, commentId],
    },
    activity(found.refId, "comment.edited", who, [{ comment: commentId }], at),
  ]);
  await recordEvent(who, {
    databaseId,
    action: "comment.edited",
    tableKey: found.tableKey,
    recordId: found.rowId,
  });
  return {
    id: found.id,
    tableKey: found.tableKey,
    rowId: found.rowId,
    author: found.author,
    body,
    createdAt: found.createdAt,
    editedAt: at,
  };
}

/** The author removes their own comment; an Owner can remove any (moderation). */
export async function removeComment(
  who: Who,
  databaseId: string,
  commentId: string,
): Promise<{ id: string; removed: true }> {
  const opened = await openDatabase(who, databaseId);
  const r = await ready(opened);
  const found = await findComment(r, commentId);
  if (found.removed) throw notFound();
  const own = found.author === who.agentId && atLeast(opened.role, "commenter");
  if (!own && !can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only the author or an Owner can remove a comment");
  }
  const at = Date.now();
  await run(r, [
    {
      sql: `UPDATE "record_timeline" SET "removed_at" = ?, "removed_by" = ? WHERE "id" = ? AND "kind" = 'comment' AND "removed_at" IS NULL`,
      params: [at, who.agentId, commentId],
    },
    activity(
      found.refId,
      "comment.removed",
      who,
      [{ comment: commentId, author: found.author }],
      at,
    ),
  ]);
  await recordEvent(who, {
    databaseId,
    action: "comment.removed",
    tableKey: found.tableKey,
    recordId: found.rowId,
  });
  return { id: commentId, removed: true };
}
