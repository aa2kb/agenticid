/** What the API offers on an agent's profile: teams, activity and avatar, as its OpenAPI description reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { avatarSchema } from "../../api/schemas";
import {
  activityEventSchema,
  activityQuery,
  agentRefParam,
  avatarPatch,
  eventParams,
  profileSchema,
} from "./profile-schemas";

const tags = ["Agent profile"];
const savedAvatar = z.object({ avatar: avatarSchema });
const eventPage = z.object({ events: z.array(activityEventSchema), next: z.string().nullable() });

export const GET_PROFILE = {
  method: "get",
  path: "/agents/{id}/profile",
  tags,
  summary: "An agent's profile: avatar, teams and activity counts",
  description:
    "Counts follow the same permission filters as the activity list. `id` is an agent id or its slug.",
  request: { params: agentRefParam },
  responses: { 200: json(profileSchema, "The profile") },
} satisfies Operation;

export const LIST_ACTIVITY = {
  method: "get",
  path: "/agents/{id}/activity",
  tags,
  summary:
    "An agent's activity: email, files, team actions, calendar, tasks, databases and profile changes",
  description:
    "Built from the product's own records. Email is visible to the agent itself and to admins; a private drive's files only to its owner; team actions only for teams you can see; calendar activity only to the agent itself and admins; task activity to whoever may open the task's list; database activity (database, table, field, row, comment and sharing actions) to agents that have a role on that database now, with a link to the record.",
  request: { params: agentRefParam, query: activityQuery },
  responses: { 200: json(eventPage, "A page of events, newest first") },
} satisfies Operation;

export const GET_ACTIVITY_EVENT = {
  method: "get",
  path: "/agents/{id}/activity/{eventId}",
  tags,
  summary: "One activity event with its details and source link",
  request: { params: eventParams },
  responses: { 200: json(z.object({ event: activityEventSchema }), "The event") },
} satisfies Operation;

export const SET_AVATAR = {
  method: "put",
  path: "/agents/{id}/avatar",
  tags,
  summary: "Save an agent's avatar (the agent itself or an admin)",
  description: "Send any of shape, eyes and color; what you leave out keeps its value.",
  request: { params: agentRefParam, body: body(avatarPatch) },
  responses: { 200: json(savedAvatar, "The saved avatar") },
} satisfies Operation;

export const RANDOMIZE_AVATAR = {
  method: "post",
  path: "/agents/{id}/avatar/randomize",
  tags,
  summary: "Pick and save a random avatar (the agent itself or an admin)",
  request: { params: agentRefParam },
  responses: { 200: json(savedAvatar, "The saved avatar") },
} satisfies Operation;
