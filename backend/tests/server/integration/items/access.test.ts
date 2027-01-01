import "./setup";
import { expect, it } from "vitest";

import { commentsSchema } from "@/server/items/schemas";

import { api, seedWorld } from "../../../support/teams-world";
import { comments, discussion, say } from "./discussion";
import { createRow, createdId, createFile } from "./fixtures";

it("stops a person who lost access, and keeps the earlier comments for the others", async () => {
  const { ann, bob } = await seedWorld();
  const crew = createdId((await api(ann, "POST", "/v1/teams", { name: "Crew" })).data, "team");
  const invitation = await api(ann, "POST", `/v1/teams/${crew}/invitations`, { agentId: bob.id });
  const invite = createdId(invitation.data, "invitation");
  await api(bob, "POST", `/v1/invitations/${invite}/accept`);
  const shared = await api(ann, "POST", "/v1/tasks/lists", { name: "Crew list", team: crew });
  const list = createdId(shared.data, "list");
  const result = await api(ann, "POST", "/v1/tasks", { list, title: "Shared work" });
  const ref = `task/${createdId(result.data, "task")}`;
  expect((await comments(bob, ref)).status).toBe(200);
  await say(bob, ref, "Bob was here");
  await api(ann, "DELETE", `/v1/teams/${crew}/members/${bob.id}`);
  expect((await comments(bob, ref)).status).toBe(404);
  expect((await say(bob, ref, "Still here?")).status).toBe(404);
  expect((await discussion(ann, ref)).comments.map((entry) => entry.body)).toContain(
    "Bob was here",
  );
});

it("keeps the discussion of a drive file for those who may open it", async () => {
  const { ann, cy } = await seedWorld();
  const { file } = await createFile(ann);
  const ref = `file/${file}`;
  expect((await say(ann, ref, "Looks good")).status).toBe(201);
  expect((await discussion(ann, ref)).comments.map((entry) => entry.body)).toEqual(["Looks good"]);
  expect((await comments(cy, ref)).status).toBe(404);
});

it("lets a viewer see the discussion but only a commenter write to a database row", async () => {
  const { ann, bob } = await seedWorld();
  const { id, row } = await createRow(ann);
  const ref = `row/${id}/requests/${row}`;
  const grants = `/v1/databases/${id}/grants`;
  const subject = { subjectType: "agent", subjectId: bob.id };
  await api(ann, "POST", grants, { ...subject, role: "viewer" });
  const view = await comments(bob, ref);
  expect(view.status).toBe(200);
  expect(commentsSchema.parse(view.data).access.comment).toBe(false);
  expect((await say(bob, ref, "Can I?")).status).toBe(403);
  await api(ann, "POST", grants, { ...subject, role: "commenter" });
  expect((await say(bob, ref, "Now I can")).status).toBe(201);
});

it("shows the comments of a row's own timeline in the same list", async () => {
  const { ann } = await seedWorld();
  const { id, row } = await createRow(ann);
  const ref = `row/${id}/requests/${row}`;
  await api(ann, "POST", `/v1/databases/${id}/tables/requests/rows/${row}/comments`, {
    body: "From the timeline",
  });
  await say(ann, ref, "From the item page");
  const bodies = (await discussion(ann, ref)).comments.map((entry) => entry.body);
  expect(bodies).toEqual(expect.arrayContaining(["From the timeline", "From the item page"]));
});
