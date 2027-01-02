/** What the Tasks API offers on lists, as OpenAPI reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { listInput, listParam, listPatch, listSchema } from "./list-schemas";
import { agentRef, subjectQuery } from "./subject-schemas";

const tags = ["Tasks"];
const shareTarget = z.object({ id: z.string(), name: z.string(), default: z.boolean() });
const oneList = z.object({ list: listSchema });

export const LIST_TASK_LISTS = {
  method: "get",
  path: "/tasks/lists",
  tags,
  summary: "The task lists an agent may open, with open counts",
  description:
    "Personal lists (private to the agent) and lists shared with its teams. Membership is checked now, so a removed member loses a shared list at once.",
  request: { query: subjectQuery },
  responses: {
    200: json(z.object({ agent: agentRef, lists: z.array(listSchema) }), "Lists by name"),
  },
} satisfies Operation;

export const CREATE_TASK_LIST = {
  method: "post",
  path: "/tasks/lists",
  tags,
  summary: "Create a list: personal, or shared with a team you belong to",
  request: { query: subjectQuery, body: body(listInput) },
  responses: { 201: json(oneList, "The new list") },
} satisfies Operation;

export const LIST_SHARE_TARGETS = {
  method: "get",
  path: "/tasks/teams",
  tags,
  summary: "The teams an agent may share a new list with",
  request: { query: subjectQuery },
  responses: {
    200: json(z.object({ teams: z.array(shareTarget) }), "Teams the agent belongs to"),
  },
} satisfies Operation;

export const GET_TASK_LIST = {
  method: "get",
  path: "/tasks/lists/{id}",
  tags,
  summary: "One list you may open",
  request: { params: listParam, query: subjectQuery },
  responses: { 200: json(oneList, "The list") },
} satisfies Operation;

export const RENAME_TASK_LIST = {
  method: "patch",
  path: "/tasks/lists/{id}",
  tags,
  summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
  request: { params: listParam, query: subjectQuery, body: body(listPatch) },
  responses: { 200: json(oneList, "The renamed list") },
} satisfies Operation;

export const DELETE_TASK_LIST = {
  method: "delete",
  path: "/tasks/lists/{id}",
  tags,
  summary: "Delete a list and the tasks in it (same people as rename)",
  request: { params: listParam, query: subjectQuery },
  responses: { 200: json(z.object({ id: z.string(), tasksRemoved: z.number() }), "Deleted") },
} satisfies Operation;
