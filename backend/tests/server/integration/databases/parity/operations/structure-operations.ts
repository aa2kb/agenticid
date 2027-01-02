import { databaseOutput as output } from "../../../../../support/database-output";
import { api } from "../../../../../support/teams-world";
import { onOrders } from "./operation";
import type { Operation } from "./operation";

const textField = (name: string): { name: string; type: string } => ({ name, type: "short_text" });

/** What only an Owner may do with the database, its tables and its fields. */
export const STRUCTURE_OPERATIONS: readonly Operation[] = [
  {
    name: "PATCH database",
    min: "owner",
    run: (actor, { url }) => api(actor, "PATCH", url, { description: `Set by ${actor.id}` }),
  },
  {
    name: "POST table",
    min: "owner",
    run: (actor, { url, sequence }) =>
      api(actor, "POST", `${url}/tables`, { key: `t${sequence()}` }),
  },
  {
    name: "PATCH table",
    min: "owner",
    run: async (actor, matrix) => {
      const table = output.table(await onOrders(matrix.people.owner, matrix, ["GET", ""]));
      const change = { label: "Orders", updatedAt: table.updatedAt };
      return onOrders(actor, matrix, ["PATCH", "", change]);
    },
  },
  {
    name: "POST table archive",
    min: "owner",
    run: async (actor, { url, people, sequence }) => {
      const made = await api(people.owner, "POST", `${url}/tables`, { key: `a${sequence()}` });
      return api(actor, "POST", `${url}/tables/${output.table(made).key}/archive`);
    },
  },
  {
    name: "POST field",
    min: "owner",
    run: (actor, matrix) =>
      onOrders(actor, matrix, ["POST", "/fields", textField(`f${matrix.sequence()}`)]),
  },
  {
    name: "PATCH field",
    min: "owner",
    run: async (actor, matrix) => {
      const path = "/fields/note__text";
      const field = output.field(await onOrders(matrix.people.owner, matrix, ["GET", path]));
      const change = { label: "Note", updatedAt: field.updatedAt };
      return onOrders(actor, matrix, ["PATCH", path, change]);
    },
  },
  {
    name: "POST field archive",
    min: "owner",
    run: async (actor, matrix) => {
      const field = textField(`g${matrix.sequence()}`);
      const made = await onOrders(matrix.people.owner, matrix, ["POST", "/fields", field]);
      return onOrders(actor, matrix, ["POST", `/fields/${output.field(made).key}/archive`]);
    },
  },
];
