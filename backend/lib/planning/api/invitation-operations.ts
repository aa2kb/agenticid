/** What the Calendar API offers a guest, and the task deadlines a calendar shows, as OpenAPI reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { deadlinesAnswer, deadlinesQuery } from "./deadline-schemas";
import { respondInput } from "./event-inputs";
import { eventPage, eventParam, eventSchema, invitationsQuery } from "./event-schemas";
import { subjectQuery } from "./subject-schemas";

const tags = ["Calendar"];
const oneEvent = z.object({ event: eventSchema });

export const ANSWER_INVITATION = {
  method: "post",
  path: "/calendar/events/{id}/respond",
  tags,
  summary: "Answer an invitation: accepted, tentative or declined",
  description:
    "Only a guest answers. The organizer gets 409 `organizer_cannot_respond`. Answering again changes the answer.",
  request: { params: eventParam, query: subjectQuery, body: body(respondInput) },
  responses: { 200: json(oneEvent, "The event with your answer") },
} satisfies Operation;

export const LIST_INVITATIONS = {
  method: "get",
  path: "/calendar/invitations",
  tags,
  summary: "Events you were invited to (not the ones you organize)",
  description:
    "Same range rules as the event list. Use `response=needs_response` for the ones waiting for an answer.",
  request: { query: invitationsQuery },
  responses: { 200: json(eventPage, "A page of invitations, earliest first") },
} satisfies Operation;

export const LIST_DEADLINES = {
  method: "get",
  path: "/calendar/task-deadlines",
  tags,
  summary:
    "Open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
  description:
    "Only tasks of lists the agent may open, not done, assigned to it and due in the range. The calendar works without this.",
  request: { query: deadlinesQuery },
  responses: {
    200: json(deadlinesAnswer, "Deadlines by date"),
  },
} satisfies Operation;
