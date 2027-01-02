/** What the Tasks API offers on tasks, as OpenAPI reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { agentRef, subjectQuery } from "./subject-schemas";
import { taskInput, taskPatch } from "./task-inputs";
import { taskParam, taskSchema, tasksQuery } from "./task-schemas";

const tags = ["Tasks"];
const oneTask = z.object({ task: taskSchema });

export const LIST_TASKS = {
  method: "get",
  path: "/tasks",
  tags,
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
} satisfies Operation;

export const CREATE_TASK = {
  method: "post",
  path: "/tasks",
  tags,
  summary: "Add a task to a list",
  description:
    "The assignee must be eligible: a personal list assigns only to its owner or nobody; a shared list to an active member of its team or nobody (422 `invalid_assignee`).",
  request: { query: subjectQuery, body: body(taskInput) },
  responses: { 201: json(oneTask, "The new task") },
} satisfies Operation;

export const GET_TASK = {
  method: "get",
  path: "/tasks/{id}",
  tags,
  summary: "One task you may open",
  request: { params: taskParam, query: subjectQuery },
  responses: { 200: json(oneTask, "The task") },
} satisfies Operation;

export const UPDATE_TASK = {
  method: "patch",
  path: "/tasks/{id}",
  tags,
  summary: "Change a task; set status done to complete it, todo to reopen it",
  request: { params: taskParam, query: subjectQuery, body: body(taskPatch) },
  responses: { 200: json(oneTask, "The changed task") },
} satisfies Operation;

export const DELETE_TASK = {
  method: "delete",
  path: "/tasks/{id}",
  tags,
  summary: "Delete a task",
  request: { params: taskParam, query: subjectQuery },
  responses: { 200: json(z.object({ id: z.string() }), "Deleted") },
} satisfies Operation;
