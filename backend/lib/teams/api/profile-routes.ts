import { OpenAPIHono } from "@hono/zod-openapi";

import { getActivityEvent } from "../../agents/activity/get-activity-event";
import { listActivity } from "../../agents/activity/list-activity";
import { getProfile } from "../../agents/get-profile";
import { randomizeAvatar } from "../../agents/randomize-avatar";
import { setAvatar } from "../../agents/set-avatar";
import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import {
  GET_ACTIVITY_EVENT,
  GET_PROFILE,
  LIST_ACTIVITY,
  RANDOMIZE_AVATAR,
  SET_AVATAR,
} from "./profile-operations";

/** An agent's profile, its activity and its avatar. */
export function profileRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, GET_PROFILE), async (c) =>
      c.json(await getProfile(c.var.caller, c.req.valid("param").id), 200),
    )
    .openapi(mountedRoute(mount, LIST_ACTIVITY), async (c) => {
      const { id } = c.req.valid("param");
      const { items, next } = await listActivity(c.var.caller, id, c.req.valid("query"));
      return c.json({ events: items, next }, 200);
    })
    .openapi(mountedRoute(mount, GET_ACTIVITY_EVENT), async (c) => {
      const { id, eventId } = c.req.valid("param");
      return c.json({ event: await getActivityEvent(c.var.caller, id, eventId) }, 200);
    })
    .openapi(mountedRoute(mount, SET_AVATAR), async (c) => {
      const { id } = c.req.valid("param");
      const { avatar } = await setAvatar(c.var.caller, id, c.req.valid("json"));
      return c.json({ avatar }, 200);
    })
    .openapi(mountedRoute(mount, RANDOMIZE_AVATAR), async (c) => {
      const { avatar } = await randomizeAvatar(c.var.caller, c.req.valid("param").id);
      return c.json({ avatar }, 200);
    });
}
