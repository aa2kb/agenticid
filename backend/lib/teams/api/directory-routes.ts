import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { agentIdOf } from "../agent-id-of";
import { createTeam } from "../create-team";
import { getTeam } from "../get-team";
import { listTeams } from "../list-teams";
import { updateTeam } from "../update-team";
import { CREATE_TEAM, GET_TEAM, LIST_TEAMS, UPDATE_TEAM } from "./team-operations";

/** The directory, one team, and creating and editing one. */
export function directoryRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, LIST_TEAMS), async (c) => {
      const { mine, ...query } = c.req.valid("query");
      return c.json(await listTeams(c.var.caller, { ...query, mine: mine !== undefined }), 200);
    })
    .openapi(mountedRoute(mount, CREATE_TEAM), async (c) => {
      const { caller } = c.var;
      const { ownerId: ref, ...input } = c.req.valid("json");
      const ownerId = ref === undefined ? undefined : await agentIdOf(caller.workspaceId, ref);
      return c.json({ team: await createTeam(caller, { ...input, ownerId }) }, 201);
    })
    .openapi(mountedRoute(mount, GET_TEAM), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ team: await getTeam(c.var.caller, id) }, 200);
    })
    .openapi(mountedRoute(mount, UPDATE_TEAM), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ team: await updateTeam(c.var.caller, id, c.req.valid("json")) }, 200);
    });
}
