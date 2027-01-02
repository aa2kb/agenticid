import { databaseOutput as output } from "../../../../../support/database-output";
import { api } from "../../../../../support/teams-world";
import type { Person } from "../../../../../support/teams-world";
import type { RoleMatrix } from "../role-matrix";
import { onOrders } from "./operation";
import type { Operation } from "./operation";

/** Changes a comment the same person has just written; whoever may not write one gets that refusal. */
async function ownComment(
  actor: Person,
  matrix: RoleMatrix,
  [method, body]: [method: string, body?: unknown],
): ReturnType<typeof api> {
  const mine = { body: "Mine" };
  const made = await onOrders(actor, matrix, ["POST", `/rows/${matrix.row}/comments`, mine]);
  if (!made.ok) return made;
  return api(actor, method, `${matrix.url}/comments/${output.comment(made).id}`, body);
}

/** What a Commenter and an Editor may do with the rows. */
export const ROW_OPERATIONS: readonly Operation[] = [
  {
    name: "POST comment",
    min: "commenter",
    run: (actor, matrix) =>
      onOrders(actor, matrix, ["POST", `/rows/${matrix.row}/comments`, { body: "Looks good" }]),
  },
  {
    name: "PATCH own comment",
    min: "commenter",
    run: (actor, matrix) => ownComment(actor, matrix, ["PATCH", { body: "Mine, edited" }]),
  },
  {
    name: "DELETE own comment",
    min: "commenter",
    run: (actor, matrix) => ownComment(actor, matrix, ["DELETE"]),
  },
  {
    name: "POST row",
    min: "editor",
    run: (actor, matrix) => {
      const data = { units__integer: 40 + matrix.sequence() };
      return onOrders(actor, matrix, ["POST", "/rows", { data }]);
    },
  },
  {
    name: "PATCH row",
    min: "editor",
    run: async (actor, matrix) => {
      const path = `/rows/${matrix.row}`;
      const { version } = output.row(await onOrders(matrix.people.owner, matrix, ["GET", path]));
      const data = { note__text: `by ${actor.id}` };
      return onOrders(actor, matrix, ["PATCH", path, { data, version }]);
    },
  },
  {
    name: "POST row archive",
    min: "editor",
    run: async (actor, matrix) => {
      const data = { units__integer: 60 + matrix.sequence() };
      const made = await onOrders(matrix.people.owner, matrix, ["POST", "/rows", { data }]);
      return onOrders(actor, matrix, ["POST", `/rows/${output.row(made).id}/archive`]);
    },
  },
  {
    name: "POST provision",
    min: "editor",
    run: (actor, { url }) => api(actor, "POST", `${url}/provision`),
  },
];
