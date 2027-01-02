import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { withSharing } from "../workspace/with-sharing";
import { archiveDatabase } from "./archive-database";
import { createDatabase } from "./create-database";
import { databaseInfo } from "./database-info";
import {
  archiveDatabaseOperation,
  createDatabaseOperation,
  databaseInfoOperation,
  listDatabasesOperation,
  navigationOperation,
  updateDatabaseOperation,
} from "./database-operations";
import { isFlagOn } from "./is-flag-on";
import { listDatabases } from "./list-databases";
import { mountOperation } from "./mount-operation";
import { navigationPage } from "./navigation-page";
import { updateDatabase } from "./update-database";
import { whoOf } from "./who-of";

/** The routes of databases themselves: list, create, read, change and archive. */
export function databaseItemRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, listDatabasesOperation), async (c) => {
      const who = whoOf(c.var.actor);
      const archived = isFlagOn(c.req.valid("query").archived);
      const found = await listDatabases(who, { archived });
      return c.json({ databases: await withSharing("database", who.workspaceId, found) }, 200);
    })
    .openapi(mountOperation(mount, createDatabaseOperation), async (c) => {
      const database = await createDatabase(whoOf(c.var.actor), c.req.valid("json"));
      return c.json({ database }, 201);
    })
    .openapi(mountOperation(mount, navigationOperation), async (c) => {
      const start = performance.now();
      const options = c.req.valid("query");
      if (options.databaseId && options.cursor) {
        throw new ApiProblemError(400, "invalid_request", "Use databaseId or cursor, not both");
      }
      const page = await navigationPage(whoOf(c.var.actor), options);
      c.header("Cache-Control", "private, no-store");
      c.header("Server-Timing", `navigation;dur=${(performance.now() - start).toFixed(1)}`);
      return c.json(page, 200);
    })
    .openapi(mountOperation(mount, databaseInfoOperation), async (c) => {
      const { id } = c.req.valid("param");
      const database = await databaseInfo(whoOf(c.var.actor), id);
      return c.json({ database }, 200);
    })
    .openapi(mountOperation(mount, updateDatabaseOperation), async (c) => {
      const { id } = c.req.valid("param");
      const database = await updateDatabase(whoOf(c.var.actor), id, c.req.valid("json"));
      return c.json({ database }, 200);
    })
    .openapi(mountOperation(mount, archiveDatabaseOperation), async (c) => {
      const { id } = c.req.valid("param");
      const database = await archiveDatabase(whoOf(c.var.actor), id);
      return c.json({ database }, 200);
    });
}
