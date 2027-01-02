import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import {
  fieldInput,
  fieldSchema,
  fieldUpdate,
  fieldUpdateSchema,
  fieldsQuery,
} from "./field-schemas";
import { INVALID, NOT_READY, TAGS, VERSION } from "./operation";
import type { Operation } from "./operation";
import { fieldParam, tableParam } from "./param-schemas";

export const listFieldsOperation = {
  method: "get",
  path: "/{id}/tables/{table}/fields",
  tags: TAGS,
  summary: "The fields of a table",
  request: {
    params: tableParam,
    query: fieldsQuery,
  },
  responses: {
    200: json(z.object({ fields: z.array(fieldSchema) }), "Fields"),
    ...NOT_READY,
  },
} satisfies Operation;

export const addFieldOperation = {
  method: "post",
  path: "/{id}/tables/{table}/fields",
  tags: TAGS,
  summary: "Add a field (Owner)",
  description:
    "Send the bare `name` and the `type` separately; the result's `key` is `<name>__<suffix>` (for example `contact_email` + `email` gives `contact_email__email`). A name that already contains a type suffix is refused. Adding a required field to a table that has rows needs a `default` (409 `field_needs_default`).",
  request: { params: tableParam, body: body(fieldInput) },
  responses: { 201: json(z.object({ field: fieldSchema }), "The field"), ...INVALID, ...NOT_READY },
} satisfies Operation;

export const getFieldOperation = {
  method: "get",
  path: "/{id}/tables/{table}/fields/{field}",
  tags: TAGS,
  summary: "One field, by its full key",
  request: { params: fieldParam },
  responses: { 200: json(z.object({ field: fieldSchema }), "The field"), ...NOT_READY },
} satisfies Operation;

export const updateFieldOperation = {
  method: "patch",
  path: "/{id}/tables/{table}/fields/{field}",
  tags: TAGS,
  summary: "Change a field: label, name, type, required, default, settings (Owner)",
  description:
    "Changing the name or the type changes the full key. The response says how many rows are affected and which values cannot be converted; with `preview` nothing changes, otherwise the change is atomic (all rows or none). Send the field's `updatedAt` as you read it (not needed with `preview`): 428 `version_required` when missing, 409 `version_conflict` when someone changed it since. A conflict with a concurrent schema change answers 409 `schema_changed`.",
  request: { params: fieldParam, body: body(fieldUpdate) },
  responses: {
    200: json(fieldUpdateSchema, "The field and the impact"),
    ...INVALID,
    ...VERSION,
    ...NOT_READY,
  },
} satisfies Operation;

export const archiveFieldOperation = {
  method: "post",
  path: "/{id}/tables/{table}/fields/{field}/archive",
  tags: TAGS,
  summary: "Archive a field (Owner)",
  description: "The values stay in the table; the field leaves rows and listings.",
  request: { params: fieldParam },
  responses: { 200: json(z.object({ field: fieldSchema }), "The archived field"), ...NOT_READY },
} satisfies Operation;
