import { databaseEvents } from "@schema";
import { beforeEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import type { Who } from "@/server/databases/access";
import { addComment } from "@/server/databases/add-comment";
import { addRow } from "@/server/databases/add-row";
import { editComment } from "@/server/databases/edit-comment";
import { putGrant } from "@/server/databases/put-grant";
import { removeComment } from "@/server/databases/remove-comment";
import { timeline } from "@/server/databases/timeline";
import { updateRow } from "@/server/databases/update-row";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const ACTIONS = [
  "database.created",
  "database.shared",
  "row.created",
  "row.updated",
  "comment.added",
  "comment.removed",
];

beforeEach(() => {
  installDatabases(memoryD1());
});

type Seeded = { ann: Who; bob: Who; databaseId: string; rowId: string; commentId: string };

/** Bob may edit Ann's orders; he added one, changed it and commented on it. */
async function seedComment(): Promise<Seeded> {
  const { ann, bob } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const { databaseId } = orders;
  await putGrant(ann, databaseId, {
    subjectType: "agent",
    subjectId: bob.agentId,
    role: "editor",
  });
  const row = await addRow(bob, orders, { data: { customer__text: "Bob's" } });
  const target = { ...orders, row: row.id };
  await updateRow(bob, target, { data: { units__integer: 1 }, version: row.version });
  const comment = await addComment(bob, target, { body: "hello" });
  return { ann, bob, databaseId, rowId: row.id, commentId: comment.id };
}

it("lets only the author edit a comment", async () => {
  const { ann, bob, databaseId, rowId, commentId } = await seedComment();
  const refused = await refusal(editComment(ann, { databaseId, commentId }, { body: "x" }));
  expect(refused.status).toBe(403);
  await editComment(bob, { databaseId, commentId }, { body: "hello again" });
  const { counts } = await timeline(ann, { databaseId, table: "orders", row: rowId });
  expect(counts).toEqual({ all: 4, comments: 1, activity: 3 });
  const comments = await timeline(
    ann,
    { databaseId, table: "orders", row: rowId },
    { filter: "comments" },
  );
  expect(comments.entries).toHaveLength(1);
});

it("records comments and activity, and drops a removed comment", async () => {
  const { ann, databaseId, rowId, commentId } = await seedComment();
  await removeComment(ann, databaseId, commentId);
  const { counts } = await timeline(ann, { databaseId, table: "orders", row: rowId });
  expect(counts.comments).toBe(0);
  const events = await db
    .select()
    .from(databaseEvents)
    .where(eq(databaseEvents.databaseId, databaseId));
  expect(events.map(({ action }) => action)).toEqual(expect.arrayContaining(ACTIONS));
});

it("refuses an author who may no longer comment, and an empty text", async () => {
  const { ann, bob, databaseId, commentId } = await seedComment();
  const target = { databaseId, commentId };
  expect(await refusal(editComment(bob, target, { body: " " }))).toMatchObject({ status: 422 });
  await putGrant(ann, databaseId, {
    subjectType: "agent",
    subjectId: bob.agentId,
    role: "viewer",
  });
  expect(await refusal(editComment(bob, target, { body: "x" }))).toMatchObject({ status: 403 });
});
