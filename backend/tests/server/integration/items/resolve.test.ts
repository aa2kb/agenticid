import "./setup";
import { expect, it } from "vitest";
import { z } from "zod";

import { itemSchema } from "@/server/items/schemas";

import { request } from "../../../support/app";
import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { createTask, createdId, createEvent, createRow, createFile } from "./fixtures";

function resolve(who: Person, ref: string): ReturnType<typeof api> {
  return api(who, "GET", `/v1/items/resolve?ref=${encodeURIComponent(ref)}`);
}

async function openItem(who: Person, ref: string): Promise<z.infer<typeof itemSchema>> {
  const result = await resolve(who, ref);
  expect(result.status).toBe(200);
  return z.object({ item: itemSchema }).parse(result.data).item;
}

it("opens tasks, task lists and events with the parent they belong to", async () => {
  const { ann } = await seedWorld();
  const { task, list } = await createTask(ann);
  const event = await createEvent(ann);
  const opened = await openItem(ann, `task/${task}`);
  expect(opened).toMatchObject({
    kind: "task",
    title: "Write notes",
    url: `https://app.agenticid.cloud/items/task/${task}`,
    parent: { ref: `list/${list}` },
    access: { read: true, comment: true },
  });
  expect(opened.breadcrumbs.at(-1)?.label).toBe("Write notes");
  expect(await openItem(ann, `list/${list}`)).toMatchObject({
    kind: "list",
    title: "Launch",
    area: "tasks",
  });
  const meeting = await openItem(ann, `event/${event}`);
  expect(meeting).toMatchObject({ kind: "event", title: "Standup", area: "calendar" });
  expect(meeting.parent.ref).toMatch(/^calendar\//u);
});

it("opens an agent by slug or ID and a team by ID", async () => {
  const { ann, bob } = await seedWorld();
  const team = createdId((await api(ann, "POST", "/v1/teams", { name: "Crew" })).data, "team");
  expect(await openItem(bob, `agent/${ann.slug}`)).toMatchObject({
    kind: "agent",
    ref: `agent/${ann.id}`,
    title: "Ann",
  });
  expect((await resolve(bob, `agent/${ann.id}`)).status).toBe(200);
  expect(await openItem(ann, `team/${team}`)).toMatchObject({ kind: "team", title: "Crew" });
});

it("opens a database, a table and a row, and the link survives renames", async () => {
  const { ann } = await seedWorld();
  const title = "Confirm revised delivery window";
  const { id, row } = await createRow(ann, title);
  const ref = `row/${id}/requests/${row}`;
  const opened = await openItem(ann, ref);
  expect(opened).toMatchObject({
    kind: "row",
    area: "databases",
    parent: { ref: `table/${id}/requests` },
  });
  expect(opened.title).toContain(title);
  expect(opened.breadcrumbs.map((crumb) => crumb.label).slice(0, 2)).toEqual([
    "Databases",
    "Orders",
  ]);
  await api(ann, "PATCH", `/v1/databases/${id}`, { name: "Orders 2026" });
  const path = `/v1/databases/${id}/tables/requests`;
  const { table } = z
    .object({ table: z.object({ updatedAt: z.number() }) })
    .parse((await api(ann, "GET", path)).data);
  const changed = await api(ann, "PATCH", path, {
    label: "Customer requests",
    updatedAt: table.updatedAt,
  });
  expect(changed.status).toBe(200);
  const again = await openItem(ann, ref);
  expect(again.breadcrumbs.map((crumb) => crumb.label)).toEqual(
    expect.arrayContaining(["Orders 2026", "Customer requests"]),
  );
  expect((await openItem(ann, `table/${id}/requests`)).parent.ref).toBe(`database/${id}`);
  expect((await openItem(ann, `database/${id}`)).kind).toBe("database");
});

it("opens a drive, a folder and a file with the folder as the parent", async () => {
  const { ann, cy } = await seedWorld();
  const { drive, folder, file } = await createFile(ann, "A");
  expect(await openItem(ann, `file/${file}`)).toMatchObject({
    kind: "file",
    title: "plan.txt",
    parent: { ref: `folder/${folder}` },
    area: "drive",
  });
  expect((await openItem(ann, `folder/${folder}`)).parent.ref).toBe(`drive/${drive}`);
  expect(await openItem(ann, `drive/${drive}`)).toMatchObject({ kind: "drive", title: "Research" });
  expect((await resolve(cy, `file/${file}`)).status).toBe(404);
});

it("answers one 404 for a missing item and another agent's private item, and 400 for a malformed ref", async () => {
  const { ann, cy } = await seedWorld();
  const { task } = await createTask(ann, "Private", "Secret plan");
  const hidden = await resolve(cy, `task/${task}`);
  const missing = await resolve(cy, "task/tk_doesnotexist");
  expect(hidden.status).toBe(404);
  expect(hidden.data).toEqual(missing.data);
  expect(JSON.stringify(hidden.data)).not.toContain("Secret");
  expect((await resolve(ann, "nonsense")).status).toBe(400);
  expect((await resolve(ann, "task/../x")).code).toBe("invalid_ref");
  expect((await resolve(ann, "bogus/abc")).code).toBe("invalid_ref");
});

it("accepts the full link as the ref", async () => {
  const { ann } = await seedWorld();
  const list = createdId(
    (await api(ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data,
    "list",
  );
  const opened = await openItem(ann, `https://app.agenticid.cloud/items/list/${list}?x=1`);
  expect(opened.ref).toBe(`list/${list}`);
});

it("needs a key", async () => {
  expect((await request("/v1/items/resolve?ref=agent/x")).status).toBe(401);
});
