import { z } from "@hono/zod-openapi";
import { searchIndexes } from "@schema";
import { db } from "void/db";

import { runSearchSync } from "@/server/search/sync";

import type { ConnectedDouble } from "../../../support/connected-backend";
import { searchOutput } from "../../../support/search-output";
import { api } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";

const titles = (out: { data: { results: { title: string }[] } }): string[] =>
  out.data.results.map((r) => r.title).toSorted();
const indexes = async (): Promise<(typeof searchIndexes.$inferSelect)[]> =>
  db.select().from(searchIndexes);

const createTaskList = async (who: Person): Promise<string> =>
  searchOutput.resourceId(await api(who, "POST", "/v1/tasks/lists", { name: "Launch" }), "list");
const database = async (who: Person, name: string): Promise<string> => {
  const id = searchOutput.resourceId(await api(who, "POST", "/v1/databases", { name }), "database");
  await api(who, "POST", `/v1/databases/${id}/tables`, {
    key: "requests",
    fields: [{ name: "title", type: "short_text" }],
  });
  return id;
};
const addRow = async (
  who: Person,
  id: string,
  data: Record<string, unknown>,
): Promise<{ id: string; version: number }> => {
  const response = await api(who, "POST", `/v1/databases/${id}/tables/requests/rows`, { data });
  return z.object({ row: z.object({ id: z.string(), version: z.number() }) }).parse(response.data)
    .row;
};

const syncSearch = (backend: ConnectedDouble): ReturnType<typeof runSearchSync> =>
  runSearchSync({ now: backend.now });
/** Creates the waiting instances, completes their first sync and lets the job see it. */
const firstSync = async (backend: ConnectedDouble): Promise<void> => {
  await syncSearch(backend);
  await backend.finish();
  await syncSearch(backend);
};
/** Set up searchable tables and task lists, and advance the connected-source sync. */
export const connectedFixtures = {
  titles,
  indexes,
  createTaskList,
  database,
  addRow,
  syncSearch,
  firstSync,
} as const;
