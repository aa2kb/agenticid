import { api } from "../../../../../support/teams-world";
import type { RoleMatrix } from "../role-matrix";
import type { Operation } from "./operation";

const readOperation = (name: string, pathOf: (matrix: RoleMatrix) => string): Operation => ({
  name: `GET ${name}`,
  min: "viewer",
  run: (actor, matrix) => api(actor, "GET", pathOf(matrix)),
});

/** What every role may read. */
export const READ_OPERATIONS: readonly Operation[] = [
  readOperation("database", ({ url }) => url),
  readOperation("navigation", ({ id }) => `/v1/databases/navigation?databaseId=${id}`),
  readOperation("overview", ({ url }) => `${url}/overview`),
  readOperation("usage", ({ url }) => `${url}/usage`),
  readOperation("tables", ({ url }) => `${url}/tables`),
  readOperation("table", ({ url }) => `${url}/tables/orders`),
  readOperation("fields", ({ url }) => `${url}/tables/orders/fields`),
  readOperation("field", ({ url }) => `${url}/tables/orders/fields/units__integer`),
  readOperation("rows", ({ url }) => `${url}/tables/orders/rows?sort=units__integer&limit=1`),
  readOperation("row", ({ url, row }) => `${url}/tables/orders/rows/${row}`),
  readOperation(
    "timeline with counts",
    ({ url, row }) => `${url}/tables/orders/rows/${row}/timeline`,
  ),
  readOperation("comment", ({ url, comment }) => `${url}/comments/${comment}`),
];
