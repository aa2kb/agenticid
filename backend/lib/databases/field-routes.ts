import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addField } from "./add-field";
import { archiveField } from "./archive-field";
import {
  addFieldOperation,
  archiveFieldOperation,
  getFieldOperation,
  listFieldsOperation,
  updateFieldOperation,
} from "./field-operations";
import { getField } from "./get-field";
import { isFlagOn } from "./is-flag-on";
import { listFields } from "./list-fields";
import { mountOperation } from "./mount-operation";
import { updateField } from "./update-field";
import { whoOf } from "./who-of";

/** The routes of the fields of a table. */
export function fieldRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, listFieldsOperation), async (c) => {
      const { id: databaseId, table } = c.req.valid("param");
      const archived = isFlagOn(c.req.valid("query").archived);
      const fields = await listFields(whoOf(c.var.actor), { databaseId, table }, { archived });
      return c.json({ fields }, 200);
    })
    .openapi(mountOperation(mount, addFieldOperation), async (c) => {
      const { id: databaseId, table } = c.req.valid("param");
      const target = { databaseId, table };
      const field = await addField(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ field }, 201);
    })
    .openapi(mountOperation(mount, getFieldOperation), async (c) => {
      const { id: databaseId, table, field: key } = c.req.valid("param");
      const target = { databaseId, table, field: key };
      return c.json({ field: await getField(whoOf(c.var.actor), target) }, 200);
    })
    .openapi(mountOperation(mount, updateFieldOperation), async (c) => {
      const { id: databaseId, table, field: key } = c.req.valid("param");
      const target = { databaseId, table, field: key };
      const change = c.req.valid("json");
      return c.json(await updateField(whoOf(c.var.actor), target, change), 200);
    })
    .openapi(mountOperation(mount, archiveFieldOperation), async (c) => {
      const { id: databaseId, table, field: key } = c.req.valid("param");
      const target = { databaseId, table, field: key };
      return c.json({ field: await archiveField(whoOf(c.var.actor), target) }, 200);
    });
}
