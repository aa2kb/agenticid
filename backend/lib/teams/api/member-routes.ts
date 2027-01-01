import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { agentIdOf } from "../agent-id-of";
import { leaveTeam } from "../members/leave-team";
import { listMembers } from "../members/list-members";
import { removeMember } from "../members/remove-member";
import { setMemberRole } from "../members/set-member-role";
import { LEAVE_TEAM, LIST_MEMBERS, REMOVE_MEMBER, SET_MEMBER_ROLE } from "./member-operations";

/** A team's roster, roles, removal and leaving. */
export function memberRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, LIST_MEMBERS), async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await listMembers(c.var.caller, id, c.req.valid("query")), 200);
    })
    .openapi(mountedRoute(mount, SET_MEMBER_ROLE), async (c) => {
      const { caller } = c.var;
      const { id, agentId: ref } = c.req.valid("param");
      const { role } = c.req.valid("json");
      const agentId = await agentIdOf(caller.workspaceId, ref);
      return c.json({ member: await setMemberRole(caller, id, { agentId, role }) }, 200);
    })
    .openapi(mountedRoute(mount, REMOVE_MEMBER), async (c) => {
      const { caller } = c.var;
      const { id, agentId } = c.req.valid("param");
      await removeMember(caller, id, await agentIdOf(caller.workspaceId, agentId));
      return c.json({ ok: true as const }, 200);
    })
    .openapi(mountedRoute(mount, LEAVE_TEAM), async (c) => {
      await leaveTeam(c.var.caller, c.req.valid("param").id);
      return c.json({ ok: true as const }, 200);
    });
}
