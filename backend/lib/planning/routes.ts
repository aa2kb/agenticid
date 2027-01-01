/**
 * The Calendar and Tasks API, written once and mounted twice: /v1 for agent keys and /api for the console's signed-in
 * person. Both call the same services, so both enforce the same permissions .
 */
import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { body, json, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  listInvitations,
  respondToEvent,
  updateEvent,
} from "./calendar";
import {
  deadlineSchema,
  deadlinesQuery,
  eventInput,
  eventParam,
  eventPatch,
  eventSchema,
  eventsQuery,
  invitationsQuery,
  listInput,
  listParam,
  listPatch,
  listSchema,
  respondInput,
  subjectQuery,
  taskInput,
  taskParam,
  taskPatch,
  taskSchema,
  tasksQuery,
} from "./schemas";
import {
  createList,
  createTask,
  deleteList,
  deleteTask,
  getList,
  getTask,
  listDeadlines,
  listLists,
  listShareTargets,
  listTasks,
  renameList,
  updateTask as changeTask,
} from "./tasks";

const agentRef = z.object({ id: z.string(), slug: z.string(), name: z.string() });
const eventPage = z.object({
  agent: agentRef,
  events: z.array(eventSchema),
  next: z.string().nullable(),
  total: z.number(),
  from: z.string(),
  to: z.string(),
});

export function planningRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string): string => `${prefix}${path}`;
  const calendar = ["Calendar"];
  const taskTags = ["Tasks"];
  const agent = (c: { req: { valid: (t: "query") => { agent?: string | undefined } } }) =>
    c.req.valid("query").agent;

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    // ---- Calendar ----
    .openapi(
      route({
        method: "get",
        path: p("/calendar/events"),
        tags: calendar,
        summary: "Events on an agent's calendar in a range: organized and invited to",
        description:
          "Times are Dubai time (UTC+4). A repeating event is returned once, with its `repeat`; show it on every day it falls on. Only the agent itself, workspace admins and the console's read-only members may open a calendar; any other agent gets 403.",
        request: { query: eventsQuery },
        responses: { 200: json(eventPage, "A page of events, earliest first") },
      }),
      async (c) => c.json(await listEvents(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/calendar/events"),
        tags: calendar,
        summary: "Create an event (you become the organizer)",
        description:
          "Guests that are agents of the workspace get an invitation they can accept, accept tentatively or decline. End must be after start (400 otherwise).",
        request: { query: subjectQuery, body: body(eventInput) },
        responses: { 201: json(z.object({ event: eventSchema }), "The new event") },
      }),
      async (c) =>
        c.json(
          { event: await createEvent(c.var.caller, c.req.valid("json") as never, agent(c)) },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/calendar/events/{id}"),
        tags: calendar,
        summary: "One event you organize or were invited to",
        request: { params: eventParam, query: subjectQuery },
        responses: { 200: json(z.object({ event: eventSchema }), "The event") },
      }),
      async (c) =>
        c.json({ event: await getEvent(c.var.caller, c.req.valid("param").id, agent(c)) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/calendar/events/{id}"),
        tags: calendar,
        summary: "Change an event (organizer only); also how you reschedule it",
        description:
          "A guest cannot change the organizer's event (403 `guest_cannot_edit`). Moving the event, or changing all-day or repeat, asks every guest to answer again.",
        request: { params: eventParam, query: subjectQuery, body: body(eventPatch) },
        responses: { 200: json(z.object({ event: eventSchema }), "The changed event") },
      }),
      async (c) =>
        c.json(
          {
            event: await updateEvent(
              c.var.caller,
              c.req.valid("param").id,
              c.req.valid("json") as never,
              agent(c),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/calendar/events/{id}"),
        tags: calendar,
        summary: "Delete an event (organizer only)",
        description:
          "Deleting a repeating event deletes every occurrence (`occurrencesRemoved` says so) and removes the invitations.",
        request: { params: eventParam, query: subjectQuery },
        responses: {
          200: json(
            z.object({
              id: z.string(),
              repeat: z.enum(["none", "daily", "weekly", "monthly"]),
              occurrencesRemoved: z.boolean(),
            }),
            "Deleted",
          ),
        },
      }),
      async (c) => c.json(await deleteEvent(c.var.caller, c.req.valid("param").id, agent(c)), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/calendar/events/{id}/respond"),
        tags: calendar,
        summary: "Answer an invitation: accepted, tentative or declined",
        description:
          "Only a guest answers. The organizer gets 409 `organizer_cannot_respond`. Answering again changes the answer.",
        request: { params: eventParam, query: subjectQuery, body: body(respondInput) },
        responses: { 200: json(z.object({ event: eventSchema }), "The event with your answer") },
      }),
      async (c) =>
        c.json(
          {
            event: await respondToEvent(
              c.var.caller,
              c.req.valid("param").id,
              c.req.valid("json").response,
              agent(c),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/calendar/invitations"),
        tags: calendar,
        summary: "Events you were invited to (not the ones you organize)",
        description:
          "Same range rules as the event list. Use `response=needs_response` for the ones waiting for an answer.",
        request: { query: invitationsQuery },
        responses: { 200: json(eventPage, "A page of invitations, earliest first") },
      }),
      async (c) => c.json(await listInvitations(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/calendar/task-deadlines"),
        tags: calendar,
        summary:
          "Open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
        description:
          "Only tasks of lists the agent may open, not done, assigned to it and due in the range. The calendar works without this.",
        request: { query: deadlinesQuery },
        responses: {
          200: json(
            z.object({ agent: agentRef, deadlines: z.array(deadlineSchema) }),
            "Deadlines by date",
          ),
        },
      }),
      async (c) => c.json(await listDeadlines(c.var.caller, c.req.valid("query")), 200),
    )
    // ---- Tasks ---- (fixed paths before /tasks/{id})
    .openapi(
      route({
        method: "get",
        path: p("/tasks/lists"),
        tags: taskTags,
        summary: "The task lists an agent may open, with open counts",
        description:
          "Personal lists (private to the agent) and lists shared with its teams. Membership is checked now, so a removed member loses a shared list at once.",
        request: { query: subjectQuery },
        responses: {
          200: json(z.object({ agent: agentRef, lists: z.array(listSchema) }), "Lists by name"),
        },
      }),
      async (c) => c.json(await listLists(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/tasks/lists"),
        tags: taskTags,
        summary: "Create a list: personal, or shared with a team you belong to",
        request: { query: subjectQuery, body: body(listInput) },
        responses: { 201: json(z.object({ list: listSchema }), "The new list") },
      }),
      async (c) =>
        c.json({ list: await createList(c.var.caller, c.req.valid("json"), agent(c)) }, 201),
    )
    .openapi(
      route({
        method: "get",
        path: p("/tasks/teams"),
        tags: taskTags,
        summary: "The teams an agent may share a new list with",
        request: { query: subjectQuery },
        responses: {
          200: json(
            z.object({
              teams: z.array(z.object({ id: z.string(), name: z.string(), default: z.boolean() })),
            }),
            "Teams the agent belongs to",
          ),
        },
      }),
      async (c) => c.json(await listShareTargets(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/tasks/lists/{id}"),
        tags: taskTags,
        summary: "One list you may open",
        request: { params: listParam, query: subjectQuery },
        responses: { 200: json(z.object({ list: listSchema }), "The list") },
      }),
      async (c) =>
        c.json({ list: await getList(c.var.caller, c.req.valid("param").id, agent(c)) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/tasks/lists/{id}"),
        tags: taskTags,
        summary:
          "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
        request: { params: listParam, query: subjectQuery, body: body(listPatch) },
        responses: { 200: json(z.object({ list: listSchema }), "The renamed list") },
      }),
      async (c) =>
        c.json(
          {
            list: await renameList(
              c.var.caller,
              c.req.valid("param").id,
              c.req.valid("json"),
              agent(c),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/tasks/lists/{id}"),
        tags: taskTags,
        summary: "Delete a list and the tasks in it (same people as rename)",
        request: { params: listParam, query: subjectQuery },
        responses: { 200: json(z.object({ id: z.string(), tasksRemoved: z.number() }), "Deleted") },
      }),
      async (c) => c.json(await deleteList(c.var.caller, c.req.valid("param").id, agent(c)), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/tasks"),
        tags: taskTags,
        summary: "Tasks of the lists an agent may open, with search and filters",
        description:
          "Open tasks first, by due date, then priority. Filter by list, open or done, status, text, assignee (`none` for Unassigned), priority and due range.",
        request: { query: tasksQuery },
        responses: {
          200: json(
            z.object({
              agent: agentRef,
              tasks: z.array(taskSchema),
              next: z.string().nullable(),
              total: z.number(),
            }),
            "A page of tasks",
          ),
        },
      }),
      async (c) => c.json(await listTasks(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/tasks"),
        tags: taskTags,
        summary: "Add a task to a list",
        description:
          "The assignee must be eligible: a personal list assigns only to its owner or nobody; a shared list to an active member of its team or nobody (422 `invalid_assignee`).",
        request: { query: subjectQuery, body: body(taskInput) },
        responses: { 201: json(z.object({ task: taskSchema }), "The new task") },
      }),
      async (c) =>
        c.json(
          { task: await createTask(c.var.caller, c.req.valid("json") as never, agent(c)) },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/tasks/{id}"),
        tags: taskTags,
        summary: "One task you may open",
        request: { params: taskParam, query: subjectQuery },
        responses: { 200: json(z.object({ task: taskSchema }), "The task") },
      }),
      async (c) =>
        c.json({ task: await getTask(c.var.caller, c.req.valid("param").id, agent(c)) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/tasks/{id}"),
        tags: taskTags,
        summary: "Change a task; set status done to complete it, todo to reopen it",
        request: { params: taskParam, query: subjectQuery, body: body(taskPatch) },
        responses: { 200: json(z.object({ task: taskSchema }), "The changed task") },
      }),
      async (c) =>
        c.json(
          {
            task: await changeTask(
              c.var.caller,
              c.req.valid("param").id,
              c.req.valid("json") as never,
              agent(c),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/tasks/{id}"),
        tags: taskTags,
        summary: "Delete a task",
        request: { params: taskParam, query: subjectQuery },
        responses: { 200: json(z.object({ id: z.string() }), "Deleted") },
      }),
      async (c) => c.json(await deleteTask(c.var.caller, c.req.valid("param").id, agent(c)), 200),
    );
}
