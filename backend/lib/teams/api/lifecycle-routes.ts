import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { jsonBody } from "../../json-body";
import { teamActivity } from "../activity";
import { agentIdOf } from "../agent-id-of";
import { archiveTeam } from "../archive-team";
import { restoreTeam } from "../restore-team";
import { transferTeam } from "../transfer-team";
import {
  ARCHIVE_TEAM,
  LIST_TEAM_ACTIVITY,
  RESTORE_TEAM,
  TRANSFER_TEAM,
} from "./lifecycle-operations";
import { restoreInput } from "./team-schemas";

/** Handing a team over, archiving and restoring it, and its activity. */
export function lifecycleRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, TRANSFER_TEAM), async (c) => {
      const { caller } = c.var;
      const { id } = c.req.valid("param");
      const newOwnerId = await agentIdOf(caller.workspaceId, c.req.valid("json").agentId);
      return c.json({ team: await transferTeam(caller, id, newOwnerId) }, 200);
    })
    .openapi(mountedRoute(mount, ARCHIVE_TEAM), async (c) =>
      c.json(await archiveTeam(c.var.caller, c.req.valid("param").id), 200),
    )
    .openapi(mountedRoute(mount, RESTORE_TEAM), async (c) => {
      const { caller } = c.var;
      const { id } = c.req.valid("param");
      const sent = restoreInput.safeParse((await jsonBody(c.req)) ?? {});
      const ref = sent.data?.ownerId;
      const ownerId = ref === undefined ? undefined : await agentIdOf(caller.workspaceId, ref);
      return c.json(await restoreTeam(caller, id, ownerId), 200);
    })
    .openapi(mountedRoute(mount, LIST_TEAM_ACTIVITY), async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await teamActivity(c.var.caller, id, c.req.valid("query")), 200);
    });
}
