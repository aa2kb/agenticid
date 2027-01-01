import { z } from "zod";

import { request } from "../../../support/app";
import { api } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";

/** Require the named creation result, without relying on the shared client's JSON type. */
export function createdId(data: unknown, name: string): string {
  const fields = z.record(z.string(), z.unknown()).parse(data);
  return z.object({ id: z.string() }).parse(fields[name]).id;
}

export async function createTask(
  owner: Person,
  name = "Launch",
  title = "Write notes",
): Promise<{ list: string; task: string }> {
  const list = createdId((await api(owner, "POST", "/v1/tasks/lists", { name })).data, "list");
  const task = createdId((await api(owner, "POST", "/v1/tasks", { list, title })).data, "task");
  return { list, task };
}

export async function createEvent(owner: Person): Promise<string> {
  const result = await api(owner, "POST", "/v1/calendar/events", {
    title: "Standup",
    start: "2026-12-14T09:00:00+04:00",
    end: "2026-12-14T09:30:00+04:00",
  });
  return createdId(result.data, "event");
}

export async function createRow(owner: Person, title = "A"): Promise<{ id: string; row: string }> {
  const id = createdId(
    (await api(owner, "POST", "/v1/databases", { name: "Orders" })).data,
    "database",
  );
  await api(owner, "POST", `/v1/databases/${id}/tables`, {
    key: "requests",
    fields: [{ name: "title", type: "short_text" }],
  });
  const result = await api(owner, "POST", `/v1/databases/${id}/tables/requests/rows`, {
    data: { title__text: title },
  });
  return { id, row: createdId(result.data, "row") };
}

export async function createFile(
  owner: Person,
  name?: string,
): Promise<{ drive: string; folder: string | undefined; file: string }> {
  const drive = createdId(
    (await api(owner, "POST", "/v1/drives", { name: "Research" })).data,
    "drive",
  );
  const folder =
    name === undefined
      ? undefined
      : createdId((await api(owner, "POST", `/v1/drives/${drive}/folders`, { name })).data, "node");
  const parent = folder === undefined ? "" : `&parent=${folder}`;
  const response = await request(`/v1/drives/${drive}/files?name=plan.txt${parent}`, {
    bearer: owner.key,
    method: "POST",
    body: "hello",
    headers: { "content-type": "application/octet-stream" },
  });
  return { drive, folder, file: createdId(await response.json(), "node") };
}
