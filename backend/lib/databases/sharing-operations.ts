import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import { INVALID, TAGS } from "./operation";
import type { Operation } from "./operation";
import { databaseParam, grantParam } from "./param-schemas";
import { candidatesSchema, grantInput, grantSchema, grantUpdate } from "./sharing-schemas";

export const listGrantsOperation = {
  method: "get",
  path: "/{id}/grants",
  tags: TAGS,
  summary: "Who has access to a database (Owner)",
  request: { params: databaseParam },
  responses: { 200: json(z.object({ grants: z.array(grantSchema) }), "Every grant") },
} satisfies Operation;

export const putGrantOperation = {
  method: "post",
  path: "/{id}/grants",
  tags: TAGS,
  summary: "Give an agent, a team or All Agents a role, or change it (Owner)",
  description:
    "Roles: viewer, commenter, editor, owner. Only agents and teams of this workspace. An agent with several grants gets the highest role. Changes apply from the next request.",
  request: { params: databaseParam, body: body(grantInput) },
  responses: { 200: json(z.object({ grant: grantSchema }), "The grant"), ...INVALID },
} satisfies Operation;

export const updateGrantOperation = {
  method: "patch",
  path: "/{id}/grants/{grantId}",
  tags: TAGS,
  summary: "Change the role of a grant (Owner)",
  description: "The last Owner cannot be demoted (409 `last_owner`).",
  request: { params: grantParam, body: body(grantUpdate) },
  responses: { 200: json(z.object({ grant: grantSchema }), "The grant"), ...INVALID },
} satisfies Operation;

export const revokeGrantOperation = {
  method: "delete",
  path: "/{id}/grants/{grantId}",
  tags: TAGS,
  summary: "Remove a grant (Owner)",
  description:
    "Other grants of the same agent, such as through a team, stay. The last Owner cannot be removed.",
  request: { params: grantParam },
  responses: { 200: json(z.object({ id: z.string(), revoked: z.literal(true) }), "Removed") },
} satisfies Operation;

export const candidatesOperation = {
  method: "get",
  path: "/{id}/candidates",
  tags: TAGS,
  summary: "Agents and teams the Owner can share with (Owner)",
  request: { params: databaseParam },
  responses: {
    200: json(
      candidatesSchema,
      "Active agents, All Agents (first) and the active teams the Owner belongs to",
    ),
  },
} satisfies Operation;
