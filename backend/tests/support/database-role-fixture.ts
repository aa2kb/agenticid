import { databaseOutput as output } from "./database-output";
import { api, seedWorld } from "./teams-world";
import type { World } from "./teams-world";
/** Roles in increasing order of permission. */
export const ROLES = ["viewer", "commenter", "editor", "owner"] as const;
/** An access level used by the database role matrix. */
export type Role = (typeof ROLES)[number];

/** Identifiers and a sequence for creating unique operation targets. */
export type Ctx = {
  allAgents: string;
  id: string;
  owner: World["ann"];
  row: string;
  comment: string;
  sequence: () => number;
};
type Fixture = {
  world: World;
  id: string;
  people: Record<Role, World["ann"]>;
  row: string;
  customer: string;
  comment: string;
  ctx: Ctx;
};
async function createTables(world: World, id: string): Promise<void> {
  await api(world.ann, "POST", `/v1/databases/${id}/tables`, {
    key: "customers",
    fields: [{ name: "name", type: "short_text" }],
  });
  await api(world.ann, "POST", `/v1/databases/${id}/tables`, {
    key: "orders",
    fields: [
      { name: "customer", type: "relation", settings: { table: "customers" } },
      { name: "units", type: "integer" },
      { name: "note", type: "short_text" },
    ],
  });
}
/** Create the owner, grants, related rows and comment exercised by the role matrix. */
export async function fixture(): Promise<Fixture> {
  const world = await seedWorld();
  const id = output.database(await api(world.ann, "POST", "/v1/databases", { name: "Matrix" })).id;
  const people: Record<Role, World["ann"]> = {
    viewer: world.bob,
    commenter: world.cy,
    editor: world.dee,
    owner: world.ann,
  };
  await createTables(world, id);
  const customer = output.row(
    await api(world.ann, "POST", `/v1/databases/${id}/tables/customers/rows`, {
      data: { name__text: "Acme" },
    }),
  ).id;
  const row = output.row(
    await api(world.ann, "POST", `/v1/databases/${id}/tables/orders/rows`, {
      data: { units__integer: 1, customer__relation: customer },
    }),
  ).id;
  const comment = output.comment(
    await api(world.ann, "POST", `/v1/databases/${id}/tables/orders/rows/${row}/comments`, {
      body: "First",
    }),
  ).id;
  for (const role of ["viewer", "commenter", "editor"] as const) {
    await api(world.ann, "POST", `/v1/databases/${id}/grants`, {
      subjectType: "agent",
      subjectId: people[role].id,
      role,
    });
  }
  let sequence = 0;
  return {
    world,
    id,
    people,
    row,
    customer,
    comment,
    ctx: {
      id,
      allAgents: world.allAgents,
      owner: world.ann,
      row,
      comment,
      sequence: () => ++sequence,
    },
  };
}
