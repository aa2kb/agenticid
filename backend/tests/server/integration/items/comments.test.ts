import "./setup";
import { expect, it } from "vitest";
import { z } from "zod";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { comments, discussion, posted, say } from "./discussion";
import { createTask } from "./fixtures";

async function taskRef(ann: Person): Promise<string> {
  const { task } = await createTask(ann);
  return `task/${task}`;
}

it("adds, lists, replies, edits and removes", async () => {
  const { ann } = await seedWorld();
  const ref = await taskRef(ann);
  expect(await discussion(ann, ref)).toMatchObject({ comments: [], total: 0, next: null });
  const first = await say(ann, ref, "First thought");
  expect(first.status).toBe(201);
  const { comment } = posted.parse(first.data);
  expect(comment).toMatchObject({
    body: "First thought",
    author: { type: "agent", id: ann.id },
    parentId: null,
    editedAt: null,
    removed: false,
    can: { edit: true, remove: true },
  });
  const reply = await say(ann, ref, { body: "And a reply", parentId: comment.id });
  const second = posted.parse(reply.data).comment;
  expect(second.parentId).toBe(comment.id);
  const deeper = await say(ann, ref, { body: "Deeper", parentId: second.id });
  const third = posted.parse(deeper.data).comment;
  expect(third.parentId).toBe(comment.id);

  const listed = await discussion(ann, ref);
  expect(listed.total).toBe(3);
  expect(listed.comments.map((entry) => entry.body)).toEqual([
    "First thought",
    "And a reply",
    "Deeper",
  ]);
  const path = `/v1/items/comments/${comment.id}`;
  const edited = await api(ann, "PATCH", path, { body: "First thought, edited" });
  const updated = posted.parse(edited.data).comment;
  expect(updated).toMatchObject({ body: "First thought, edited" });
  expect(updated.editedAt).toMatch(/./su);
  const removed = await api(ann, "DELETE", path);
  expect(removed.data).toEqual({ id: comment.id, removed: true });
  const after = await discussion(ann, ref);
  expect(after.comments.find((entry) => entry.id === comment.id)).toMatchObject({
    removed: true,
    body: "",
  });
  expect(after.comments).toHaveLength(3);
  await api(ann, "DELETE", `/v1/items/comments/${second.id}`);
  await api(ann, "DELETE", `/v1/items/comments/${third.id}`);
  expect((await discussion(ann, ref)).comments).toHaveLength(0);
});

it("pages the discussion", async () => {
  const { ann } = await seedWorld();
  const ref = await taskRef(ann);
  for (let index = 1; index <= 5; index++) await say(ann, ref, `Note ${index}`);
  const first = await discussion(ann, ref, "&limit=2");
  expect(first.comments).toHaveLength(2);
  expect(first.next).toMatch(/./su);
  const nextQuery = (cursor: string | null): string =>
    `&limit=2&cursor=${encodeURIComponent(z.string().parse(cursor))}`;
  const second = await discussion(ann, ref, nextQuery(first.next));
  expect(second.comments).toHaveLength(2);
  const third = await discussion(ann, ref, nextQuery(second.next));
  expect(third.comments).toHaveLength(1);
  expect(third.next).toBeNull();
  const bodies = [...first.comments, ...second.comments, ...third.comments].map(
    (entry) => entry.body,
  );
  expect(new Set(bodies).size).toBe(5);
  expect((await comments(ann, ref, "&cursor=garbage")).status).toBe(400);
});

it("checks the body, the parent and who may change a comment", async () => {
  const { ann, bob } = await seedWorld();
  const ref = await taskRef(ann);
  expect((await say(ann, ref, "   ")).status).toBe(422);
  expect((await say(ann, ref, "x".repeat(2001))).status).toBe(400);
  expect((await say(ann, ref, { body: "ok", parentId: "ic_missing" })).status).toBe(422);
  const { comment } = posted.parse((await say(ann, ref, "Mine")).data);
  const path = `/v1/items/comments/${comment.id}`;
  expect((await api(bob, "PATCH", path, { body: "Hijack" })).status).toBeGreaterThanOrEqual(403);
  expect((await api(bob, "DELETE", path)).status).toBeGreaterThanOrEqual(403);
  expect((await discussion(ann, ref)).comments[0]?.body).toBe("Mine");
});

it("gives a stranger no discussion and no hint that it exists", async () => {
  const { ann, cy } = await seedWorld();
  const ref = await taskRef(ann);
  await say(ann, ref, "Private words");
  const read = await comments(cy, ref);
  expect(read.status).toBe(404);
  expect(JSON.stringify(read.data)).not.toContain("Private");
  expect((await say(cy, ref, "Let me in")).status).toBe(404);
});
