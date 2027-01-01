import "./setup";
import { expect, it } from "vitest";
import { z } from "zod";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { createTask, createEvent, createRow, createdId, createFile } from "./fixtures";

const APP = "https://app.agenticid.cloud/items";
const linked = z.object({
  url: z.string(),
  parent: z.object({ ref: z.string().nullable(), url: z.string() }),
});

async function readField(owner: Person, path: string, key: string): Promise<unknown> {
  const response = await api(owner, "GET", path);
  return z.record(z.string(), z.unknown()).parse(response.data)[key];
}

it("adds the permanent link and the parent to tasks, lists and events", async () => {
  const { ann } = await seedWorld();
  const { task, list } = await createTask(ann);
  const event = await createEvent(ann);
  expect(await readField(ann, `/v1/tasks/${task}`, "task")).toMatchObject({
    url: `${APP}/task/${task}`,
    parent: { ref: `list/${list}`, url: `${APP}/list/${list}` },
  });
  const tasks = z.array(linked).parse(await readField(ann, "/v1/tasks", "tasks"));
  expect(tasks[0]).toMatchObject({ url: `${APP}/task/${task}`, parent: { ref: `list/${list}` } });
  expect(await readField(ann, `/v1/tasks/lists/${list}`, "list")).toMatchObject({
    url: `${APP}/list/${list}`,
    parent: { ref: null, url: "https://app.agenticid.cloud/tasks" },
  });
  expect(await readField(ann, `/v1/calendar/events/${event}`, "event")).toMatchObject({
    url: `${APP}/event/${event}`,
    parent: { ref: `calendar/${ann.id}` },
  });
});

it("adds them to agents, teams and databases, tables and rows", async () => {
  const { ann, bob } = await seedWorld();
  expect(await readField(ann, `/v1/agents/${bob.id}`, "agent")).toMatchObject({
    url: `${APP}/agent/${bob.id}`,
    parent: { ref: null },
  });
  expect(linked.parse(await readField(ann, "/v1/me", "agent")).url).toBe(`${APP}/agent/${ann.id}`);
  const team = createdId((await api(ann, "POST", "/v1/teams", { name: "Crew" })).data, "team");
  expect(linked.parse(await readField(ann, `/v1/teams/${team}`, "team")).url).toBe(
    `${APP}/team/${team}`,
  );
  const { id, row } = await createRow(ann);
  const path = `/v1/databases/${id}`;
  expect(linked.parse(await readField(ann, path, "database")).url).toBe(`${APP}/database/${id}`);
  const tables = z.array(linked).parse(await readField(ann, `${path}/tables`, "tables"));
  expect(tables[0]).toMatchObject({
    url: `${APP}/table/${id}/requests`,
    parent: { ref: `database/${id}` },
  });
  const rowsPath = `${path}/tables/requests/rows`;
  expect(await readField(ann, `${rowsPath}/${row}`, "row")).toMatchObject({
    url: `${APP}/row/${id}/requests/${row}`,
    parent: { ref: `table/${id}/requests` },
  });
  const rows = z.array(linked).parse(await readField(ann, rowsPath, "rows"));
  expect(rows[0]?.parent.ref).toBe(`table/${id}/requests`);
});

it("adds them to drive files and folders, with the folder or the drive as parent", async () => {
  const { ann } = await seedWorld();
  const { drive, file, folder } = await createFile(ann, "Plans");
  const path = `/v1/drives/${drive}`;
  expect(await readField(ann, `${path}/files/${file}`, "node")).toMatchObject({
    url: `${APP}/file/${file}`,
    parent: { ref: `folder/${folder}` },
  });
  const nodes = z
    .array(linked.extend({ id: z.string() }))
    .parse(await readField(ann, `${path}/nodes`, "items"));
  expect(nodes.find((node) => node.id === folder)).toMatchObject({
    url: `${APP}/folder/${folder}`,
    parent: { ref: `drive/${drive}` },
  });
  expect(linked.parse(await readField(ann, path, "drive")).url).toBe(`${APP}/drive/${drive}`);
});

it("leaves the answers of writes and of the item routes alone", async () => {
  const { ann } = await seedWorld();
  const result = await api(ann, "POST", "/v1/tasks/lists", { name: "Launch" });
  const { list } = z.object({ list: z.looseObject({ id: z.string() }) }).parse(result.data);
  expect(list.url).toBeUndefined();
});
