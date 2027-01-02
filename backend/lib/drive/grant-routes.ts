import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { whoOf } from "../databases/who-of";
import { candidates } from "./candidates";
import {
  candidatesOperation,
  listGrantsOperation,
  putGrantOperation,
  removeGrantOperation,
  transferOperation,
} from "./grant-operations";
import { listGrants } from "./list-grants";
import { putGrant } from "./put-grant";
import { removeGrant } from "./remove-grant";
import { transferOwnership } from "./transfer-ownership";

/** The routes of a Shared Drive's access: its grants, whom to share with and its owner. */
export function grantRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, listGrantsOperation), async (c) =>
      c.json(await listGrants(whoOf(c.var.actor), c.req.valid("param").id), 200),
    )
    .openapi(mountedRoute(mount, putGrantOperation), async (c) => {
      const { id } = c.req.valid("param");
      const grant = await putGrant(whoOf(c.var.actor), id, c.req.valid("json"));
      return c.json({ grant }, 200);
    })
    .openapi(mountedRoute(mount, removeGrantOperation), async (c) => {
      const { id: driveId, grantId } = c.req.valid("param");
      await removeGrant(whoOf(c.var.actor), { driveId, grantId });
      return c.json({ removed: true as const }, 200);
    })
    .openapi(mountedRoute(mount, candidatesOperation), async (c) =>
      c.json(await candidates(whoOf(c.var.actor), c.req.valid("param").id), 200),
    )
    .openapi(mountedRoute(mount, transferOperation), async (c) => {
      const { agentId } = c.req.valid("json");
      const who = whoOf(c.var.actor);
      return c.json({ drive: await transferOwnership(who, c.req.valid("param").id, agentId) }, 200);
    });
}
