import type { RoleMatrix } from "./role-matrix";

type Call = readonly [method: string, path: string, body?: unknown];

const onDatabase = (url: string, id: string): Call[] => [
  ["GET", url],
  ["PATCH", url, { name: "Mine" }],
  ["POST", `${url}/archive`],
  ["POST", `${url}/provision`],
  ["GET", `/v1/databases/navigation?databaseId=${id}`],
  ["GET", `${url}/overview`],
  ["GET", `${url}/usage`],
  ["GET", `${url}/candidates`],
];

const onTables = (url: string): Call[] => [
  ["GET", `${url}/tables`],
  ["POST", `${url}/tables`, { key: "x" }],
  ["GET", `${url}/tables/orders`],
  ["PATCH", `${url}/tables/orders`, { label: "X" }],
  ["POST", `${url}/tables/orders/archive`],
  ["GET", `${url}/tables/orders/fields`],
  ["POST", `${url}/tables/orders/fields`, { name: "x", type: "short_text" }],
  ["GET", `${url}/tables/orders/fields/units__integer`],
  ["PATCH", `${url}/tables/orders/fields/units__integer`, { label: "X" }],
  ["POST", `${url}/tables/orders/fields/units__integer/archive`],
];

const onRows = (url: string, { row, comment }: RoleMatrix): Call[] => [
  ["GET", `${url}/tables/orders/rows`],
  ["POST", `${url}/tables/orders/rows`, { data: {} }],
  ["GET", `${url}/tables/orders/rows/${row}`],
  ["PATCH", `${url}/tables/orders/rows/${row}`, { data: {} }],
  ["POST", `${url}/tables/orders/rows/${row}/archive`],
  ["GET", `${url}/tables/orders/rows/${row}/timeline`],
  ["POST", `${url}/tables/orders/rows/${row}/comments`, { body: "x" }],
  ["GET", `${url}/comments/${comment}`],
  ["PATCH", `${url}/comments/${comment}`, { body: "x" }],
  ["DELETE", `${url}/comments/${comment}`],
];

const onGrants = (url: string, subjectId: string): Call[] => [
  ["GET", `${url}/grants`],
  ["POST", `${url}/grants`, { subjectType: "agent", subjectId, role: "owner" }],
  ["PATCH", `${url}/grants/dg_x`, { role: "viewer" }],
  ["DELETE", `${url}/grants/dg_x`],
];

/** Every call someone could try on the database `id`, with what the matrix's own database holds. */
export function strangerCalls(matrix: RoleMatrix, id: string): Call[] {
  const url = `/v1/databases/${id}`;
  return [
    ...onDatabase(url, id),
    ...onTables(url),
    ...onRows(url, matrix),
    ...onGrants(url, matrix.world.boss.id),
  ];
}
