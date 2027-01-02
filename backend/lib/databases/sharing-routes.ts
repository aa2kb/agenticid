import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { candidates } from "./candidates";
import { listGrants } from "./list-grants";
import { mountOperation } from "./mount-operation";
import { putGrant } from "./put-grant";
import { revokeGrant } from "./revoke-grant";
import {
  candidatesOperation,
  listGrantsOperation,
  putGrantOperation,
  revokeGrantOperation,
  updateGrantOperation,
} from "./sharing-operations";
import { updateGrant } from "./update-grant";
import { whoOf } from "./who-of";

/** The routes that show and change who has access to a database. */
export function sharingRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, listGrantsOperation), async (c) => {
      const { id } = c.req.valid("param");
      const grants = await listGrants(whoOf(c.var.actor), id);
      return c.json({ grants }, 200);
    })
    .openapi(mountOperation(mount, putGrantOperation), async (c) => {
      const { id } = c.req.valid("param");
      const grant = await putGrant(whoOf(c.var.actor), id, c.req.valid("json"));
      return c.json({ grant }, 200);
    })
    .openapi(mountOperation(mount, updateGrantOperation), async (c) => {
      const { grantId, id: databaseId } = c.req.valid("param");
      const target = { databaseId, grant: grantId };
      const grant = await updateGrant(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ grant }, 200);
    })
    .openapi(mountOperation(mount, revokeGrantOperation), async (c) => {
      const { grantId, id: databaseId } = c.req.valid("param");
      const target = { databaseId, grant: grantId };
      return c.json(await revokeGrant(whoOf(c.var.actor), target), 200);
    })
    .openapi(mountOperation(mount, candidatesOperation), async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await candidates(whoOf(c.var.actor), id), 200);
    });
}
