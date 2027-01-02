import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { archiveTable } from "./archive-table";
import { createTable } from "./create-table";
import { getTable } from "./get-table";
import { listTables } from "./list-tables";
import { mountOperation } from "./mount-operation";
import {
  archiveTableOperation,
  createTableOperation,
  getTableOperation,
  listTablesOperation,
  updateTableOperation,
} from "./table-operations";
import { updateTable } from "./update-table";
import { whoOf } from "./who-of";

/** The routes of the tables of a database. */
export function tableRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, listTablesOperation), async (c) => {
      const { id } = c.req.valid("param");
      const tables = await listTables(whoOf(c.var.actor), id);
      return c.json({ tables }, 200);
    })
    .openapi(mountOperation(mount, createTableOperation), async (c) => {
      const { id } = c.req.valid("param");
      const table = await createTable(whoOf(c.var.actor), id, c.req.valid("json"));
      return c.json({ table }, 201);
    })
    .openapi(mountOperation(mount, getTableOperation), async (c) => {
      const { id, table: key } = c.req.valid("param");
      const table = await getTable(whoOf(c.var.actor), id, key);
      return c.json({ table }, 200);
    })
    .openapi(mountOperation(mount, updateTableOperation), async (c) => {
      const { id: databaseId, table: key } = c.req.valid("param");
      const target = { databaseId, table: key };
      const table = await updateTable(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ table }, 200);
    })
    .openapi(mountOperation(mount, archiveTableOperation), async (c) => {
      const { id, table: key } = c.req.valid("param");
      const table = await archiveTable(whoOf(c.var.actor), id, key);
      return c.json({ table }, 200);
    });
}
