import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addRow } from "./add-row";
import { archiveRow } from "./archive-row";
import { getRow } from "./get-row";
import { listRows } from "./list-rows";
import { mountOperation } from "./mount-operation";
import {
  addRowOperation,
  archiveRowOperation,
  getRowOperation,
  listRowsOperation,
  updateRowOperation,
} from "./row-operations";
import { rowQueryOf } from "./row-query-of";
import { updateRow } from "./update-row";
import { whoOf } from "./who-of";

/** The routes of the rows of a table. */
export function rowRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, listRowsOperation), async (c) => {
      const { id: databaseId, table } = c.req.valid("param");
      const query = rowQueryOf(c.req.valid("query"));
      return c.json(await listRows(whoOf(c.var.actor), { databaseId, table }, query), 200);
    })
    .openapi(mountOperation(mount, addRowOperation), async (c) => {
      const { id: databaseId, table } = c.req.valid("param");
      const row = await addRow(whoOf(c.var.actor), { databaseId, table }, c.req.valid("json"));
      return c.json({ row }, 201);
    })
    .openapi(mountOperation(mount, getRowOperation), async (c) => {
      const { id: databaseId, table, row: rowId } = c.req.valid("param");
      const target = { databaseId, table, row: rowId };
      return c.json({ row: await getRow(whoOf(c.var.actor), target) }, 200);
    })
    .openapi(mountOperation(mount, updateRowOperation), async (c) => {
      const { id: databaseId, table, row: rowId } = c.req.valid("param");
      const target = { databaseId, table, row: rowId };
      const row = await updateRow(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ row }, 200);
    })
    .openapi(mountOperation(mount, archiveRowOperation), async (c) => {
      const { id: databaseId, table, row: rowId } = c.req.valid("param");
      const target = { databaseId, table, row: rowId };
      return c.json({ row: await archiveRow(whoOf(c.var.actor), target) }, 200);
    });
}
