import { api } from "../../../../../support/teams-world";
import type { Person } from "../../../../../support/teams-world";
import type { Role, RoleMatrix } from "../role-matrix";

/** One operation of the API with the lowest role that may use it. An operation that destroys something makes its own target first. */
export type Operation = {
  name: string;
  min: Role;
  run: (actor: Person, matrix: RoleMatrix) => ReturnType<typeof api>;
};

/** A call on the order table, or on `path` inside it. */
export function onOrders(
  actor: Person,
  { url }: RoleMatrix,
  [method, path, body]: [method: string, path: string, body?: unknown],
): ReturnType<typeof api> {
  return api(actor, method, `${url}/tables/orders${path}`, body);
}
