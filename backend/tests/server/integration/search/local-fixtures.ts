import { searchOutput } from "../../../support/search-output";
import { api, seedWorld } from "../../../support/teams-world";
import type { Person, World } from "../../../support/teams-world";

const refs = (out: { data: { results: { ref: string }[] } }): string[] =>
  out.data.results.map((r) => r.ref);
const titles = (out: { data: { results: { title: string }[] } }): string[] =>
  out.data.results.map((r) => r.title);
const sharedDrive = async (who: Person, name: string): Promise<string> =>
  searchOutput.resourceId(await api(who, "POST", "/v1/drives", { name }), "drive");
const database = async (
  who: Person,
  name: string,
  fields: { name: string; type: string }[] = [{ name: "title", type: "short_text" }],
): Promise<string> => {
  const id = searchOutput.resourceId(await api(who, "POST", "/v1/databases", { name }), "database");
  await api(who, "POST", `/v1/databases/${id}/tables`, { key: "requests", fields });
  return id;
};
const addRow = async (who: Person, id: string, data: Record<string, unknown>): Promise<string> =>
  searchOutput.resourceId(
    await api(who, "POST", `/v1/databases/${id}/tables/requests/rows`, { data }),
    "row",
  );

async function world(): Promise<{ workspace: World; list: string; task: string }> {
  const workspace = await seedWorld();
  const list = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks/lists", { name: "Launch" }),
    "list",
  );
  const task = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks", {
      list,
      title: "Prepare the quarterly invoice summary",
    }),
    "task",
  );
  return { workspace, list, task };
}
/** Set up the records used by local search scenarios and read their result order. */
export const localFixtures = { refs, titles, sharedDrive, database, addRow, world } as const;
