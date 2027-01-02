import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import { INVALID, NOT_READY, TAGS, VERSION } from "./operation";
import type { Operation } from "./operation";
import { rowParam, tableParam } from "./param-schemas";
import { rowInput, rowPatch, rowSchema, rowsQuery, rowsSchema } from "./row-schemas";

export const listRowsOperation = {
  method: "get",
  path: "/{id}/tables/{table}/rows",
  tags: TAGS,
  summary: "Rows of a table: paging, search, sorting, filters",
  description:
    "Server-side and cursor-based: pass `next` as `cursor`. Keys in `sort`, `filter` and `fields` are full field keys.",
  request: { params: tableParam, query: rowsQuery },
  responses: { 200: json(rowsSchema, "A page of rows"), ...INVALID, ...NOT_READY },
} satisfies Operation;

export const addRowOperation = {
  method: "post",
  path: "/{id}/tables/{table}/rows",
  tags: TAGS,
  summary: "Add a row (Editor)",
  description:
    '`data` is keyed by full field keys, like `{"contact_email__email": "orders@example.com", "units__integer": 12}`. Bare names, unknown fields and a wrong type suffix are refused with an error that names the key.',
  request: { params: tableParam, body: body(rowInput) },
  responses: { 201: json(z.object({ row: rowSchema }), "The row"), ...INVALID, ...NOT_READY },
} satisfies Operation;

export const getRowOperation = {
  method: "get",
  path: "/{id}/tables/{table}/rows/{row}",
  tags: TAGS,
  summary: "One row",
  request: { params: rowParam },
  responses: { 200: json(z.object({ row: rowSchema }), "The row"), ...NOT_READY },
} satisfies Operation;

export const updateRowOperation = {
  method: "patch",
  path: "/{id}/tables/{table}/rows/{row}",
  tags: TAGS,
  summary: "Change a row (Editor)",
  description:
    "Only the keys in `data` change. `version` is required: send the version you read. A missing version answers 428 `version_required` and a version that is no longer current 409 `version_conflict`, so an update never replaces a newer edit. Read the row again and apply your change to it.",
  request: { params: rowParam, body: body(rowPatch) },
  responses: {
    200: json(z.object({ row: rowSchema }), "The row"),
    ...INVALID,
    ...VERSION,
    ...NOT_READY,
  },
} satisfies Operation;

export const archiveRowOperation = {
  method: "post",
  path: "/{id}/tables/{table}/rows/{row}/archive",
  tags: TAGS,
  summary: "Archive a row (Editor)",
  description: "Keeps the row, its references and its timeline; it leaves the default list.",
  request: { params: rowParam },
  responses: { 200: json(z.object({ row: rowSchema }), "The row"), ...NOT_READY },
} satisfies Operation;
