import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import { sharingSchema } from "../workspace/sharing";
import {
  databaseInput,
  databaseListQuery,
  databaseSchema,
  databaseUpdate,
  usageQuery,
  usageSchema,
} from "./database-schemas";
import { navigationQuery, navigationSchema } from "./navigation-schemas";
import { INVALID, NOT_READY, TAGS } from "./operation";
import type { Operation } from "./operation";
import { databaseParam } from "./param-schemas";
import { overviewSchema } from "./table-schemas";

export const listDatabasesOperation = {
  method: "get",
  path: "",
  tags: TAGS,
  summary: "The databases you can see",
  description: "Each database has its own D1 database. `role` is what you may do on it.",
  request: { query: databaseListQuery },
  responses: {
    200: json(
      z.object({ databases: z.array(databaseSchema.extend({ sharing: sharingSchema })) }),
      "Databases you can see",
    ),
  },
} satisfies Operation;

export const createDatabaseOperation = {
  method: "post",
  path: "",
  tags: TAGS,
  summary: "Create a database",
  description:
    "Creates the database, its own D1 database and you as its Owner. A personal database starts private to you; with `teamId` it belongs to that team. If storage cannot be created right now the database exists with `storage: failed`; retry with `POST /databases/{id}/provision` (never creates a second one).",
  request: { body: body(databaseInput) },
  responses: { 201: json(z.object({ database: databaseSchema }), "The new database"), ...INVALID },
} satisfies Operation;

export const navigationOperation = {
  method: "get",
  path: "/navigation",
  tags: TAGS,
  summary: "List active table keys and labels across visible databases",
  description:
    "In database ID order. A ready database with no tables is empty. If storage is unavailable, retry just that database with databaseId. Hidden and archived databases are omitted and return 404 on direct retry. Read fields separately with the tables endpoint.",
  request: { query: navigationQuery },
  responses: {
    200: json(navigationSchema, "Navigation page with per-database availability"),
  },
} satisfies Operation;

export const databaseInfoOperation = {
  method: "get",
  path: "/{id}",
  tags: TAGS,
  summary: "One database you can see",
  request: { params: databaseParam },
  responses: { 200: json(z.object({ database: databaseSchema }), "The database") },
} satisfies Operation;

export const updateDatabaseOperation = {
  method: "patch",
  path: "/{id}",
  tags: TAGS,
  summary: "Rename or describe a database (Owner)",
  description: "The D1 database, the data and the sharing stay as they are.",
  request: { params: databaseParam, body: body(databaseUpdate) },
  responses: { 200: json(z.object({ database: databaseSchema }), "The database") },
} satisfies Operation;

export const archiveDatabaseOperation = {
  method: "post",
  path: "/{id}/archive",
  tags: TAGS,
  summary: "Archive a database (Owner)",
  description:
    "Archiving keeps every table, row and the history. An archived database leaves the default list.",
  request: { params: databaseParam },
  responses: { 200: json(z.object({ database: databaseSchema }), "The archived database") },
} satisfies Operation;

export const retryProvisionOperation = {
  method: "post",
  path: "/{id}/provision",
  tags: TAGS,
  summary: "Retry creating the database's storage (Owner or Editor)",
  description:
    "Safe to repeat: every attempt uses the same D1 name, so there is never a second D1 database.",
  request: { params: databaseParam },
  responses: {
    200: json(z.object({ database: databaseSchema }), "The database, `storage: ready`"),
    ...NOT_READY,
  },
} satisfies Operation;

export const overviewOperation = {
  method: "get",
  path: "/{id}/overview",
  tags: TAGS,
  summary: "Tables, row totals and per-table field and row counts",
  request: { params: databaseParam },
  responses: { 200: json(overviewSchema, "The overview"), ...NOT_READY },
} satisfies Operation;

export const databaseUsageOperation = {
  method: "get",
  path: "/{id}/usage",
  tags: TAGS,
  summary: "Storage used, available and the limit, with the time it was measured",
  description:
    "Measured from Cloudflare. When it cannot be measured the state says `unavailable` or `stale`; it is never shown as zero.",
  request: { params: databaseParam, query: usageQuery },
  responses: { 200: json(z.object({ usage: usageSchema }), "The measurement") },
} satisfies Operation;
