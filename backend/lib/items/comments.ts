/**
 * The discussion of an item: comments and replies by people and agents. Reading and writing both open the item first, so
 * the item's own access decides who may read and who may comment, and revoking access blocks the record and its discussion
 * at once. Row comments that already live in a database's own storage are read in the same list .
 */
import { itemComments, users } from "@schema";
import { and, asc, eq, inArray } from "void/db";

import { COMMENT_MAX, parseRef, refString } from "@/lib/items/refs";
import type { ItemRef } from "@/lib/items/refs";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";
import {
  editComment as editRowComment,
  removeComment as removeRowComment,
  timeline,
} from "../databases/timeline";
import { newId } from "../ids";
import { agentsById } from "../teams/model";
import { viaAgents } from "./context";
import type { ItemContext } from "./context";
import { resolveItem } from "./resolve";
import type { ResolvedItem } from "./resolve";

export type ItemComment = {
  id: string;
  ref: string;
  /** The top-level comment this replies to; null for a top-level comment. */
  parentId: string | null;
  author: { type: "agent" | "member"; id: string; name: string };
  /** Empty once removed. */
  body: string;
  createdAt: string;
  editedAt: string | null;
  removed: boolean;
  can: { edit: boolean; remove: boolean };
};

export type CommentPage = {
  item: { ref: string; title: string; url: string };
  comments: ItemComment[];
  next: string | null;
  total: number;
};

const PAGE_DEFAULT = 50;
const PAGE_MAX = 100;
const SCAN_CAP = 1000;

const invalid = (message: string) => new ApiProblem(422, "invalid_value", message);

function cleanBody(raw: string): string {
  const text = raw.trim();
  if (!text) throw invalid("body: a comment cannot be empty");
  if (text.length > COMMENT_MAX) throw invalid(`body: at most ${COMMENT_MAX} characters`);
  return text;
}

type Raw = {
  id: string;
  parentId: string | null;
  authorType: "agent" | "member";
  authorId: string;
  body: string;
  createdAt: number;
  editedAt: number | null;
  removed: boolean;
  legacy: boolean;
};

async function authorNames(
  workspaceId: string,
  raws: Pick<Raw, "authorType" | "authorId">[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const agentIds = [
    ...new Set(raws.filter((r) => r.authorType === "agent").map((r) => r.authorId)),
  ];
  const userIds = [
    ...new Set(raws.filter((r) => r.authorType === "member").map((r) => r.authorId)),
  ];
  for (const [id, a] of await agentsById(workspaceId, agentIds)) {
    out.set(`agent:${id}`, a.displayName);
  }
  if (userIds.length > 0) {
    const rows = await db
      .select({ id: users.id, first: users.firstName, last: users.lastName })
      .from(users)
      .where(inArray(users.id, userIds));
    for (const u of rows) {
      out.set(`member:${u.id}`, `${u.first} ${u.last}`.trim() || "Workspace member");
    }
  }
  return out;
}

const present = (
  ref: string,
  raw: Raw,
  names: Map<string, string>,
  can: { edit: boolean; remove: boolean },
): ItemComment => ({
  id: raw.id,
  ref,
  parentId: raw.parentId,
  author: {
    type: raw.authorType,
    id: raw.authorId,
    name:
      names.get(`${raw.authorType}:${raw.authorId}`) ??
      (raw.authorType === "agent" ? "Unknown agent" : "Workspace member"),
  },
  body: raw.removed ? "" : raw.body,
  createdAt: new Date(raw.createdAt).toISOString(),
  editedAt: raw.editedAt === null ? null : new Date(raw.editedAt).toISOString(),
  removed: raw.removed,
  can,
});

const sameAuthor = (ctx: ItemContext, raw: Pick<Raw, "authorType" | "authorId">) =>
  raw.authorType === ctx.me.type && raw.authorId === ctx.me.id;

/** Every comment of the item, oldest first: the central ones and, for a row, the ones in the database's own timeline. */
async function loadAll(ctx: ItemContext, ref: ItemRef): Promise<Raw[]> {
  const rows = await db
    .select()
    .from(itemComments)
    .where(
      and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.itemRef, refString(ref))),
    )
    .orderBy(asc(itemComments.createdAt), asc(itemComments.id))
    .limit(SCAN_CAP);
  const all: Raw[] = rows.map((r) => ({
    id: r.id,
    parentId: r.parentId,
    authorType: r.authorType,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.getTime(),
    editedAt: r.editedAt?.getTime() ?? null,
    removed: r.removedAt !== null,
    legacy: false,
  }));
  if (ref.kind === "row") {
    const [databaseId, tableKey, rowId] = ref.ids as [string, string, string];
    const { value } = await viaAgents(ctx, (who) =>
      timeline(who, databaseId, tableKey, rowId, { filter: "comments", limit: 200 }),
    );
    for (const e of value.entries) {
      if (e.kind === "comment") {
        all.push({
          id: e.id,
          parentId: null,
          authorType: "agent",
          authorId: e.author,
          body: e.body,
          createdAt: e.createdAt,
          editedAt: e.editedAt,
          removed: false,
          legacy: true,
        });
      }
    }
  }
  return all.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

/** A removed comment stays only while a reply hangs from it, so the thread still reads. */
function visible(all: Raw[]): Raw[] {
  const parents = new Set(all.filter((r) => !r.removed && r.parentId).map((r) => r.parentId!));
  return all.filter((r) => !r.removed || parents.has(r.id));
}

const encode = (at: number, id: string) =>
  btoa(`${at}|${id}`).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
function decode(cursor: string): [number, string] {
  try {
    const [at, id] = atob(cursor.replaceAll("-", "+").replaceAll("_", "/")).split("|");
    if (at && id && Number.isFinite(Number(at))) return [Number(at), id];
  } catch {
    // falls through
  }
  throw new ApiProblem(400, "invalid_cursor", "The cursor is not valid. Start from the first page");
}

function allowed(ctx: ItemContext, item: ResolvedItem, raw: Raw) {
  const own = item.access.comment && sameAuthor(ctx, raw) && !raw.removed;
  // A comment kept in a database's own timeline is changed there by its author's key; a console person edits it in the row's Timeline.
  const can = raw.legacy ? own && !ctx.console : own;
  return { edit: can, remove: can };
}

export async function listComments(
  ctx: ItemContext,
  ref: ItemRef,
  query: { limit?: number | undefined; cursor?: string | undefined },
): Promise<CommentPage & { access: ResolvedItem["access"] }> {
  const item = await resolveItem(ctx, ref);
  const canonical = parseRef(item.ref)!;
  const shown = visible(await loadAll(ctx, canonical));
  const limit = Math.min(Math.max(query.limit ?? PAGE_DEFAULT, 1), PAGE_MAX);
  const after = query.cursor ? decode(query.cursor) : null;
  const rest = after
    ? shown.filter((r) => r.createdAt > after[0] || (r.createdAt === after[0] && r.id > after[1]))
    : shown;
  const slice = rest.slice(0, limit);
  const names = await authorNames(ctx.workspaceId, slice);
  const last = slice.at(-1);
  return {
    item: { ref: item.ref, title: item.title, url: item.url },
    comments: slice.map((r) => present(item.ref, r, names, allowed(ctx, item, r))),
    next: rest.length > limit && last ? encode(last.createdAt, last.id) : null,
    total: shown.filter((r) => !r.removed).length,
    access: item.access,
  };
}

export async function addComment(
  ctx: ItemContext,
  ref: ItemRef,
  input: { body: string; parentId?: string | null | undefined },
): Promise<ItemComment> {
  const item = await resolveItem(ctx, ref);
  if (!item.access.comment) {
    throw new ApiProblem(403, "forbidden", "You can read this item but not comment on it");
  }
  const canonical = parseRef(item.ref)!;
  const body = cleanBody(input.body);
  let parentId: string | null = null;
  if (input.parentId) {
    const parent = (await loadAll(ctx, canonical)).find((r) => r.id === input.parentId);
    if (!parent || parent.removed) throw invalid("parentId: reply to a comment of this item");
    // One level of replies: a reply to a reply joins the same thread.
    parentId = parent.parentId ?? parent.id;
  }
  const id = newId("ic");
  const at = new Date(nextTime());
  await db.insert(itemComments).values({
    id,
    workspaceId: ctx.workspaceId,
    itemKind: canonical.kind,
    itemRef: item.ref,
    parentId,
    authorType: ctx.me.type,
    authorId: ctx.me.id,
    body,
    createdAt: at,
  });
  const raw: Raw = {
    id,
    parentId,
    authorType: ctx.me.type,
    authorId: ctx.me.id,
    body,
    createdAt: at.getTime(),
    editedAt: null,
    removed: false,
    legacy: false,
  };
  return present(item.ref, raw, await authorNames(ctx.workspaceId, [raw]), {
    edit: true,
    remove: true,
  });
}

/** Comments of one instance never share a millisecond, so they keep the order they were written in. */
let lastTime = 0;
const nextTime = () => (lastTime = Math.max(Date.now(), lastTime + 1));

type Stored = typeof itemComments.$inferSelect;

async function findCentral(ctx: ItemContext, commentId: string): Promise<Stored | null> {
  const [row] = await db
    .select()
    .from(itemComments)
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)))
    .limit(1);
  return row ?? null;
}

/** Opens the comment's item first: a comment on an item the asker can no longer open does not exist for them. */
async function openComment(ctx: ItemContext, commentId: string, refText?: string) {
  const central = await findCentral(ctx, commentId);
  if (central) {
    const ref = parseRef(central.itemRef);
    if (!ref) throw notFound();
    return { item: await resolveItem(ctx, ref), central, ref };
  }
  const ref = refText ? parseRef(refText) : null;
  if (!ref || ref.kind !== "row") throw notFound();
  return { item: await resolveItem(ctx, ref), central: null, ref };
}

export async function updateComment(
  ctx: ItemContext,
  commentId: string,
  input: { body: string; ref?: string | undefined },
): Promise<ItemComment> {
  const { item, central, ref } = await openComment(ctx, commentId, input.ref);
  const body = cleanBody(input.body);
  if (!central) {
    if (ctx.console) {
      throw new ApiProblem(403, "forbidden", "Edit this comment in the row's Timeline");
    }
    const [databaseId, tableKey, rowId] = ref.ids as [string, string, string];
    const found = (
      await timeline(
        { workspaceId: ctx.workspaceId, agentId: ctx.me.id },
        databaseId,
        tableKey,
        rowId,
        { filter: "comments", limit: 200 },
      )
    ).entries.find((e) => e.id === commentId);
    if (!found || found.kind !== "comment") throw notFound();
    const done = await editRowComment(
      { workspaceId: ctx.workspaceId, agentId: ctx.me.id },
      databaseId,
      commentId,
      { body },
    );
    const raw: Raw = {
      id: done.id,
      parentId: null,
      authorType: "agent",
      authorId: done.author,
      body: done.body,
      createdAt: done.createdAt,
      editedAt: done.editedAt,
      removed: false,
      legacy: true,
    };
    return present(
      item.ref,
      raw,
      await authorNames(ctx.workspaceId, [raw]),
      allowed(ctx, item, raw),
    );
  }
  if (central.removedAt) throw notFound();
  if (!item.access.comment) {
    throw new ApiProblem(403, "forbidden", "You can read this item but not comment on it");
  }
  if (!sameAuthor(ctx, central)) {
    throw new ApiProblem(403, "forbidden", "Only the author can edit a comment");
  }
  const at = new Date();
  await db
    .update(itemComments)
    .set({ body, editedAt: at })
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)));
  const raw: Raw = {
    id: central.id,
    parentId: central.parentId,
    authorType: central.authorType,
    authorId: central.authorId,
    body,
    createdAt: central.createdAt.getTime(),
    editedAt: at.getTime(),
    removed: false,
    legacy: false,
  };
  return present(item.ref, raw, await authorNames(ctx.workspaceId, [raw]), {
    edit: true,
    remove: true,
  });
}

export async function deleteComment(
  ctx: ItemContext,
  commentId: string,
  refText?: string,
): Promise<{ id: string; removed: true }> {
  const { item, central, ref } = await openComment(ctx, commentId, refText);
  if (!central) {
    if (ctx.console) {
      throw new ApiProblem(403, "forbidden", "Remove this comment in the row's Timeline");
    }
    const [databaseId] = ref.ids as [string];
    await removeRowComment(
      { workspaceId: ctx.workspaceId, agentId: ctx.me.id },
      databaseId,
      commentId,
    );
    return { id: commentId, removed: true };
  }
  if (central.removedAt) throw notFound();
  if (!item.access.comment) {
    throw new ApiProblem(403, "forbidden", "You can read this item but not comment on it");
  }
  if (!sameAuthor(ctx, central)) {
    throw new ApiProblem(403, "forbidden", "Only the author can remove a comment");
  }
  await db
    .update(itemComments)
    .set({ removedAt: new Date(), body: "" })
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)));
  return { id: commentId, removed: true };
}
