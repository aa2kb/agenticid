import "./setup";
import { expect, it } from "vitest";
import { z } from "zod";

import { commentsSchema } from "@/server/items/schemas";

import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { comments, posted, say } from "./discussion";
import { createTask } from "./fixtures";

async function comparePages(owner: Person, ref: string): Promise<void> {
  const listedCli = await cli(owner, "items", "comments", "list", ref, "--limit", "2");
  const listedApi = await comments(owner, ref, "&limit=2");
  expect(listedCli.data).toEqual(listedApi.data);
  const cursor = z.string().parse(commentsSchema.parse(listedApi.data).next);
  expect(cursor).toMatch(/./su);
  const next = await cli(
    owner,
    "items",
    "comments",
    "list",
    ref,
    "--limit",
    "2",
    "--cursor",
    cursor,
  );
  expect(commentsSchema.parse(next.data).comments).toHaveLength(1);
}

async function compareEdits(ann: Person, bob: Person, id: string): Promise<void> {
  const path = `/v1/items/comments/${id}`;
  const edited = await cli(ann, "items", "comments", "edit", id, "--body", "First, edited");
  expect(posted.parse(edited.data).comment).toMatchObject({ body: "First, edited" });
  const updated = await api(ann, "PATCH", path, { body: "First, again" });
  expect(posted.parse(updated.data).comment.editedAt).toMatch(/./su);
  const denied = await cli(bob, "items", "comments", "edit", id, "--body", "Mine now");
  const deniedApi = await api(bob, "PATCH", path, { body: "Mine now" });
  expect(denied.ok).toBe(false);
  expect(denied.code).toBe(deniedApi.code);
}

it("resolves, comments, replies, edits and removes the same way on both surfaces", async () => {
  const { ann, bob } = await seedWorld();
  const { task } = await createTask(ann);
  const ref = `task/${task}`;
  const link = `https://app.agenticid.cloud/items/${ref}`;
  const viaApi = await api(ann, "GET", `/v1/items/resolve?ref=${encodeURIComponent(link)}`);
  const viaCli = await cli(ann, "items", "resolve", link);
  expect(viaCli.ok).toBe(true);
  expect(viaCli.data).toEqual(viaApi.data);
  const added = await cli(ann, "items", "comments", "add", ref, "--body", "First");
  const { comment } = posted.parse(added.data);
  expect(comment).toMatchObject({ body: "First", parentId: null });
  const reply = await say(ann, ref, { body: "Second", parentId: comment.id });
  expect(reply.status).toBe(201);
  const second = await cli(
    ann,
    "items",
    "comments",
    "add",
    ref,
    "--body",
    "Third",
    "--reply-to",
    comment.id,
  );
  expect(posted.parse(second.data).comment.parentId).toBe(comment.id);
  await comparePages(ann, ref);
  await compareEdits(ann, bob, comment.id);
  expect((await cli(ann, "items", "comments", "remove", comment.id)).ok).toBe(false);
  expect(await cli(ann, "items", "comments", "remove", comment.id, "--yes")).toMatchObject({
    ok: true,
    data: { removed: true },
  });
  const replyId = posted.parse(reply.data).comment.id;
  expect((await api(ann, "DELETE", `/v1/items/comments/${replyId}`)).data).toMatchObject({
    removed: true,
  });
  expect((await cli(ann, "items", "resolve", "nonsense")).ok).toBe(false);
});

const activity = z.object({ events: z.array(z.unknown()) });
const profile = z.object({ counts: z.object({ comments: z.number() }) });

it("lists comments under type=comment, counted, and hides them from those who cannot open the item", async () => {
  const { ann, bob } = await seedWorld();
  const { task } = await createTask(ann, "Private plans");
  const ref = `task/${task}`;
  expect((await say(ann, ref, "A note about the launch")).status).toBe(201);
  const path = `/v1/agents/${ann.id}`;
  const own = await api(ann, "GET", `${path}/activity?type=comment`);
  expect(own.status).toBe(200);
  const { events } = activity.parse(own.data);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ type: "comment" });
  expect(JSON.stringify(events[0])).toContain(ref);
  expect(profile.parse((await api(ann, "GET", `${path}/profile`)).data).counts.comments).toBe(1);
  expect(profile.parse((await api(bob, "GET", `${path}/profile`)).data).counts.comments).toBe(0);
  const bobs = await api(bob, "GET", `${path}/activity?type=comment`);
  expect(activity.partial().parse(bobs.data).events ?? []).toHaveLength(0);
  expect(JSON.stringify(bobs.data)).not.toContain("A note about the launch");
  const fromCli = await cli(ann, "agents", "activity", ann.slug, "--type", "comment");
  expect(activity.parse(fromCli.data).events).toHaveLength(1);
});
