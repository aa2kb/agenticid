import { databaseOutput as output } from "../../../../support/database-output";
import { api, seedWorld } from "../../../../support/teams-world";
import type { Person, World } from "../../../../support/teams-world";
import { newDatabase } from "./items-database";

/** Roles in increasing order of permission. */
export const ROLES = ["viewer", "commenter", "editor", "owner"] as const;
/** An access level used by the database role matrix. */
export type Role = (typeof ROLES)[number];

/** A database shared with one agent of each role, and what it holds. */
export type RoleMatrix = {
  world: World;
  id: string;
  /** The database's own path in the API. */
  url: string;
  people: Record<Role, Person>;
  /** An order, the customer it belongs to, and the owner's comment on it. */
  row: string;
  customer: string;
  comment: string;
  /** A new number each time, for what an operation creates. */
  sequence: () => number;
};

async function createTables({ ann }: World, url: string): Promise<void> {
  await api(ann, "POST", `${url}/tables`, {
    key: "customers",
    fields: [{ name: "name", type: "short_text" }],
  });
  await api(ann, "POST", `${url}/tables`, {
    key: "orders",
    fields: [
      { name: "customer", type: "relation", settings: { table: "customers" } },
      { name: "units", type: "integer" },
      { name: "note", type: "short_text" },
    ],
  });
}

async function addContent(
  { ann }: World,
  url: string,
): Promise<Pick<RoleMatrix, "row" | "customer" | "comment">> {
  const acme = { data: { name__text: "Acme" } };
  const customer = output.row(await api(ann, "POST", `${url}/tables/customers/rows`, acme)).id;
  const order = { data: { units__integer: 1, customer__relation: customer } };
  const row = output.row(await api(ann, "POST", `${url}/tables/orders/rows`, order)).id;
  const first = { body: "First" };
  const said = await api(ann, "POST", `${url}/tables/orders/rows/${row}/comments`, first);
  return { row, customer, comment: output.comment(said).id };
}

/** Create the owner, grants, related rows and comment exercised by the role matrix. */
export async function roleMatrix(): Promise<RoleMatrix> {
  const world = await seedWorld();
  const { ann: owner, bob: viewer, cy: commenter, dee: editor } = world;
  const id = await newDatabase(owner, "Matrix");
  const url = `/v1/databases/${id}`;
  await createTables(world, url);
  const content = await addContent(world, url);
  for (const [role, { id: subjectId }] of Object.entries({ viewer, commenter, editor })) {
    await api(owner, "POST", `${url}/grants`, { subjectType: "agent", subjectId, role });
  }
  let count = 0;
  const people = { viewer, commenter, editor, owner };
  return { world, id, url, people, ...content, sequence: () => ++count };
}
