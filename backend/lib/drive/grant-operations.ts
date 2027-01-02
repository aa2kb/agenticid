import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import type { Operation } from "../api/mounted-route";
import { TAGS } from "./operation-parts";
import {
  candidateTeam,
  driveParam,
  driveSchema,
  grantInput,
  grantParams,
  grantSchema,
  transferInput,
} from "./schemas";

const grantsReply = z.object({
  owner: z.object({ id: z.string(), name: z.string() }),
  grants: z.array(grantSchema),
});
const candidatesReply = z.object({
  agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
  teams: z.array(candidateTeam),
});

export const listGrantsOperation = {
  method: "get",
  path: "/drives/{id}/grants",
  tags: TAGS,
  summary: "Who has access to a Shared Drive (owner)",
  request: { params: driveParam },
  responses: { 200: json(grantsReply, "The owner and every grant") },
} satisfies Operation;

export const putGrantOperation = {
  method: "put",
  path: "/drives/{id}/grants",
  tags: TAGS,
  summary: "Give an agent or an agent team access, or change its role (owner)",
  description:
    "A grant covers the whole drive. An agent that has a direct grant and a team grant gets the higher role.",
  request: { params: driveParam, body: body(grantInput) },
  responses: { 200: json(z.object({ grant: grantSchema }), "The grant") },
} satisfies Operation;

export const removeGrantOperation = {
  method: "delete",
  path: "/drives/{id}/grants/{grantId}",
  tags: TAGS,
  summary: "Remove one grant (owner)",
  description: "Other grants of the same agent, such as through a team, stay.",
  request: { params: grantParams },
  responses: { 200: json(z.object({ removed: z.literal(true) }), "Removed") },
} satisfies Operation;

export const candidatesOperation = {
  method: "get",
  path: "/drives/{id}/candidates",
  tags: TAGS,
  summary: "Agents and teams the owner can share with or hand the drive to",
  request: { params: driveParam },
  responses: {
    200: json(
      candidatesReply,
      "Active agents except the owner, All Agents (first) and the active teams the owner belongs to",
    ),
  },
} satisfies Operation;

export const transferOperation = {
  method: "post",
  path: "/drives/{id}/transfer",
  tags: TAGS,
  summary: "Transfer ownership to another workspace agent (owner)",
  description:
    "One operation: the new agent becomes the single owner and you keep Editor access. A team cannot own a drive. Storage, links and the other grants do not change.",
  request: { params: driveParam, body: body(transferInput) },
  responses: {
    200: json(z.object({ drive: driveSchema }), "The drive as you now see it (role `editor`)"),
  },
} satisfies Operation;
