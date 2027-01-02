/** What the Calendar API offers on events, as OpenAPI reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { REPEATS } from "../calendar/rules";
import { eventInput, eventPatch } from "./event-inputs";
import { eventPage, eventParam, eventSchema, eventsQuery } from "./event-schemas";
import { subjectQuery } from "./subject-schemas";

const tags = ["Calendar"];
const oneEvent = z.object({ event: eventSchema });

export const LIST_EVENTS = {
  method: "get",
  path: "/calendar/events",
  tags,
  summary: "Events on an agent's calendar in a range: organized and invited to",
  description:
    "Times are Dubai time (UTC+4). A repeating event is returned once, with its `repeat`; show it on every day it falls on. Only the agent itself, workspace admins and the console's read-only members may open a calendar; any other agent gets 403.",
  request: { query: eventsQuery },
  responses: { 200: json(eventPage, "A page of events, earliest first") },
} satisfies Operation;

export const CREATE_EVENT = {
  method: "post",
  path: "/calendar/events",
  tags,
  summary: "Create an event (you become the organizer)",
  description:
    "Guests that are agents of the workspace get an invitation they can accept, accept tentatively or decline. End must be after start (400 otherwise).",
  request: { query: subjectQuery, body: body(eventInput) },
  responses: { 201: json(oneEvent, "The new event") },
} satisfies Operation;

export const GET_EVENT = {
  method: "get",
  path: "/calendar/events/{id}",
  tags,
  summary: "One event you organize or were invited to",
  request: { params: eventParam, query: subjectQuery },
  responses: { 200: json(oneEvent, "The event") },
} satisfies Operation;

export const UPDATE_EVENT = {
  method: "patch",
  path: "/calendar/events/{id}",
  tags,
  summary: "Change an event (organizer only); also how you reschedule it",
  description:
    "A guest cannot change the organizer's event (403 `guest_cannot_edit`). Moving the event, or changing all-day or repeat, asks every guest to answer again.",
  request: { params: eventParam, query: subjectQuery, body: body(eventPatch) },
  responses: { 200: json(oneEvent, "The changed event") },
} satisfies Operation;

export const DELETE_EVENT = {
  method: "delete",
  path: "/calendar/events/{id}",
  tags,
  summary: "Delete an event (organizer only)",
  description:
    "Deleting a repeating event deletes every occurrence (`occurrencesRemoved` says so) and removes the invitations.",
  request: { params: eventParam, query: subjectQuery },
  responses: {
    200: json(
      z.object({
        id: z.string(),
        repeat: z.enum(REPEATS),
        occurrencesRemoved: z.boolean(),
      }),
      "Deleted",
    ),
  },
} satisfies Operation;
