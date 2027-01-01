import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { listInvitations } from "../calendar/list-invitations";
import { respondToEvent } from "../calendar/respond-to-event";
import { listDeadlines } from "../tasks/list-deadlines";
import { ANSWER_INVITATION, LIST_DEADLINES, LIST_INVITATIONS } from "./invitation-operations";

/** What an agent was invited to, its answers, and the task deadlines its calendar can show. */
export function invitationRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, ANSWER_INVITATION), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      const { response } = c.req.valid("json");
      return c.json({ event: await respondToEvent(c.var.caller, target, response) }, 200);
    })
    .openapi(mountedRoute(mount, LIST_INVITATIONS), async (c) =>
      c.json(await listInvitations(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, LIST_DEADLINES), async (c) =>
      c.json(await listDeadlines(c.var.caller, c.req.valid("query")), 200),
    );
}
