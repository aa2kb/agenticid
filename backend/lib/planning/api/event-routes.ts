import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { createEvent } from "../calendar/create-event";
import { deleteEvent } from "../calendar/delete-event";
import { getEvent } from "../calendar/get-event";
import { listEvents } from "../calendar/list-events";
import { updateEvent } from "../calendar/update-event";
import {
  CREATE_EVENT,
  DELETE_EVENT,
  GET_EVENT,
  LIST_EVENTS,
  UPDATE_EVENT,
} from "./event-operations";

/** The events on an agent's calendar: reading, creating, changing and deleting them. */
export function eventRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, LIST_EVENTS), async (c) =>
      c.json(await listEvents(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, CREATE_EVENT), async (c) => {
      const { agent } = c.req.valid("query");
      return c.json({ event: await createEvent(c.var.caller, c.req.valid("json"), agent) }, 201);
    })
    .openapi(mountedRoute(mount, GET_EVENT), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ event: await getEvent(c.var.caller, target) }, 200);
    })
    .openapi(mountedRoute(mount, UPDATE_EVENT), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ event: await updateEvent(c.var.caller, target, c.req.valid("json")) }, 200);
    })
    .openapi(mountedRoute(mount, DELETE_EVENT), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json(await deleteEvent(c.var.caller, target), 200);
    });
}
