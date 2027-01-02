import { databaseOutput as output } from "../../../../support/database-output";
import { api, seedWorld } from "../../../../support/teams-world";
import type { Person, World } from "../../../../support/teams-world";
import type { FieldIn } from "./databases-surface";

/** A database named `name` that `who` has just created; the answer is its id. */
export async function newDatabase(who: Person, name: string): Promise<string> {
  return output.database(await api(who, "POST", "/v1/databases", { name })).id;
}

/** A new workspace where Ann owns a database with one table, `items`. */
export async function itemsDatabase(
  name: string,
  fields: readonly FieldIn[],
): Promise<{ world: World; id: string; itemsUrl: string }> {
  const world = await seedWorld();
  const id = await newDatabase(world.ann, name);
  await api(world.ann, "POST", `/v1/databases/${id}/tables`, { key: "items", fields });
  return { world, id, itemsUrl: `/v1/databases/${id}/tables/items` };
}
