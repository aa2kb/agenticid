import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { whoOf } from "../databases/who-of";
import { withSharing } from "../workspace/with-sharing";
import { createSharedDrive } from "./create-shared-drive";
import { driveInfo } from "./drive-info";
import {
  createDriveOperation,
  driveInfoOperation,
  listDrivesOperation,
  provisionDriveOperation,
  renameDriveOperation,
} from "./drive-operations";
import { listDrives } from "./list-drives";
import { renameDrive } from "./rename-drive";
import { retryProvision } from "./retry-provision";

/** The routes of drives themselves: list, create, read, rename and retry the bucket. */
export function driveItemRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, listDrivesOperation), async (c) => {
      const who = whoOf(c.var.actor);
      const found = await listDrives(who);
      return c.json({ drives: await withSharing("drive", who.workspaceId, found) }, 200);
    })
    .openapi(mountedRoute(mount, createDriveOperation), async (c) => {
      const drive = await createSharedDrive(whoOf(c.var.actor), c.req.valid("json").name);
      return c.json({ drive }, 201);
    })
    .openapi(mountedRoute(mount, driveInfoOperation), async (c) => {
      const drive = await driveInfo(whoOf(c.var.actor), c.req.valid("param").id);
      return c.json({ drive }, 200);
    })
    .openapi(mountedRoute(mount, renameDriveOperation), async (c) => {
      const { id } = c.req.valid("param");
      const drive = await renameDrive(whoOf(c.var.actor), id, c.req.valid("json").name);
      return c.json({ drive }, 200);
    })
    .openapi(mountedRoute(mount, provisionDriveOperation), async (c) => {
      const drive = await retryProvision(whoOf(c.var.actor), c.req.valid("param").id);
      return c.json({ drive }, 200);
    });
}
