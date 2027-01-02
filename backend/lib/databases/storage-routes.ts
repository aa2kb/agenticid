import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import {
  databaseUsageOperation,
  overviewOperation,
  retryProvisionOperation,
} from "./database-operations";
import { databaseUsage } from "./database-usage";
import { isFlagOn } from "./is-flag-on";
import { mountOperation } from "./mount-operation";
import { overview } from "./overview";
import { retryProvision } from "./retry-provision";
import { whoOf } from "./who-of";

/** The routes of a database's storage: provisioning, the overview of its tables and its usage. */
export function storageRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, retryProvisionOperation), async (c) => {
      const { id } = c.req.valid("param");
      const database = await retryProvision(whoOf(c.var.actor), id);
      return c.json({ database }, 200);
    })
    .openapi(mountOperation(mount, overviewOperation), async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await overview(whoOf(c.var.actor), id), 200);
    })
    .openapi(mountOperation(mount, databaseUsageOperation), async (c) => {
      const { id } = c.req.valid("param");
      const force = isFlagOn(c.req.valid("query").refresh);
      const usage = await databaseUsage(whoOf(c.var.actor), id, { force });
      return c.json({ usage }, 200);
    });
}
