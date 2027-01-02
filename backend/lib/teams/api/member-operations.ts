/** What the Teams API offers on the members of a team, as its OpenAPI description reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { memberParams, memberSchema, membersQuery, rolePatch } from "./member-schemas";
import { teamParam } from "./team-schemas";

const tags = ["Teams"];
const done = z.object({ ok: z.literal(true) });
const memberPage = z.object({
  members: z.array(memberSchema),
  next: z.string().nullable(),
  total: z.number(),
});

export const LIST_MEMBERS = {
  method: "get",
  path: "/teams/{id}/members",
  tags,
  summary: "A team's roster, with roles",
  description: "For All Agents the roster is every active agent, marked automatic.",
  request: { params: teamParam, query: membersQuery },
  responses: { 200: json(memberPage, "A page of members") },
} satisfies Operation;

export const SET_MEMBER_ROLE = {
  method: "patch",
  path: "/teams/{id}/members/{agentId}",
  tags,
  summary: "Change a member's role between Manager and Member (owner or admin)",
  request: { params: memberParams, body: body(rolePatch) },
  responses: { 200: json(z.object({ member: memberSchema }), "The member with the new role") },
} satisfies Operation;

export const REMOVE_MEMBER = {
  method: "delete",
  path: "/teams/{id}/members/{agentId}",
  tags,
  summary: "Remove a member (owner or admin; a manager may remove Members)",
  request: { params: memberParams },
  responses: { 200: json(done, "Removed") },
} satisfies Operation;

export const LEAVE_TEAM = {
  method: "post",
  path: "/teams/{id}/leave",
  tags,
  summary: "Leave a team (the owner must transfer ownership first)",
  request: { params: teamParam },
  responses: { 200: json(done, "You left the team") },
} satisfies Operation;
