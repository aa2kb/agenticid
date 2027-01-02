import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import { INVALID, NOT_READY, TAGS, VERSION } from "./operation";
import type { Operation } from "./operation";
import { databaseParam, tableParam } from "./param-schemas";
import { tableInput, tableSchema, tableUpdate } from "./table-schemas";

export const listTablesOperation = {
  method: "get",
  path: "/{id}/tables",
  tags: TAGS,
  summary: "The tables of a database, with their fields",
  request: { params: databaseParam },
  responses: {
    200: json(z.object({ tables: z.array(tableSchema) }), "Tables"),
    ...NOT_READY,
  },
} satisfies Operation;

export const createTableOperation = {
  method: "post",
  path: "/{id}/tables",
  tags: TAGS,
  summary: "Create a table (Owner)",
  description:
    "Creates a real table. Initial fields are given as a bare `name` and a `type`; the column is `<name>__<type suffix>`.",
  request: { params: databaseParam, body: body(tableInput) },
  responses: { 201: json(z.object({ table: tableSchema }), "The table"), ...INVALID, ...NOT_READY },
} satisfies Operation;

export const getTableOperation = {
  method: "get",
  path: "/{id}/tables/{table}",
  tags: TAGS,
  summary: "One table with its fields",
  request: { params: tableParam },
  responses: { 200: json(z.object({ table: tableSchema }), "The table"), ...NOT_READY },
} satisfies Operation;

export const updateTableOperation = {
  method: "patch",
  path: "/{id}/tables/{table}",
  tags: TAGS,
  summary: "Change a table's label (Owner)",
  description:
    "The table key is its real name and does not change. Send the table's `updatedAt` as you read it (428 `version_required` when missing, 409 `version_conflict` when someone changed it since).",
  request: { params: tableParam, body: body(tableUpdate) },
  responses: { 200: json(z.object({ table: tableSchema }), "The table"), ...VERSION, ...NOT_READY },
} satisfies Operation;

export const archiveTableOperation = {
  method: "post",
  path: "/{id}/tables/{table}/archive",
  tags: TAGS,
  summary: "Archive a table (Owner)",
  description:
    "Keeps the rows and the history. Refused while another table's relation points at it (`table_in_use`).",
  request: { params: tableParam },
  responses: { 200: json(z.object({ table: tableSchema }), "The archived table"), ...NOT_READY },
} satisfies Operation;
