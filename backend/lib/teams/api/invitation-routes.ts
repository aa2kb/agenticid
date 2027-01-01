import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { agentIdOf } from "../agent-id-of";
import { acceptInvitation } from "../invitations/accept-invitation";
import { declineInvitation } from "../invitations/decline-invitation";
import { getInvitation } from "../invitations/get-invitation";
import { inviteAgent } from "../invitations/invite-agent";
import { listInvitations } from "../invitations/list-invitations";
import { revokeInvitation } from "../invitations/revoke-invitation";
import {
  ACCEPT_INVITATION,
  DECLINE_INVITATION,
  GET_INVITATION,
  INVITE_AGENT,
  LIST_INVITATIONS,
  LIST_TEAM_INVITATIONS,
  REVOKE_INVITATION,
} from "./invitation-operations";

/** Inviting to a team, a team's invitations, and answering or withdrawing one. */
export function invitationRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, INVITE_AGENT), async (c) => {
      const { caller } = c.var;
      const { id } = c.req.valid("param");
      const { agentId: ref, message } = c.req.valid("json");
      const agentId = await agentIdOf(caller.workspaceId, ref);
      const { invitation, created } = await inviteAgent(caller, id, { agentId, message });
      return created ? c.json({ invitation }, 201) : c.json({ invitation }, 200);
    })
    .openapi(mountedRoute(mount, LIST_TEAM_INVITATIONS), async (c) => {
      const { caller } = c.var;
      const { id: teamId } = c.req.valid("param");
      const direction = caller.agentId && !caller.admin ? "outgoing" : "all";
      const query = { ...c.req.valid("query"), teamId, direction } as const;
      return c.json(await listInvitations(caller, query), 200);
    })
    .openapi(mountedRoute(mount, LIST_INVITATIONS), async (c) =>
      c.json(await listInvitations(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, GET_INVITATION), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ invitation: await getInvitation(c.var.caller, id) }, 200);
    })
    .openapi(mountedRoute(mount, ACCEPT_INVITATION), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ invitation: await acceptInvitation(c.var.caller, id) }, 200);
    })
    .openapi(mountedRoute(mount, DECLINE_INVITATION), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ invitation: await declineInvitation(c.var.caller, id) }, 200);
    })
    .openapi(mountedRoute(mount, REVOKE_INVITATION), async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ invitation: await revokeInvitation(c.var.caller, id) }, 200);
    });
}
