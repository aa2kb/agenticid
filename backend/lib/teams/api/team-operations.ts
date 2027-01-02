/** What the Teams API offers on teams themselves, as its OpenAPI description reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { teamInput, teamParam, teamPatch, teamSchema, teamsQuery } from "./team-schemas";

const tags = ["Teams"];
const oneTeam = z.object({ team: teamSchema });
const teamPage = z.object({
  teams: z.array(teamSchema),
  next: z.string().nullable(),
  total: z.number(),
});

export const LIST_TEAMS = {
  method: "get",
  path: "/teams",
  tags,
  summary: "The team directory you may see",
  description:
    "All Agents comes first and is marked Default. Agents see the teams they belong to; workspace admins see all of them. Archived teams are listed with `status=archived` or `all`.",
  request: { query: teamsQuery },
  responses: { 200: json(teamPage, "A page of teams") },
} satisfies Operation;

export const CREATE_TEAM = {
  method: "post",
  path: "/teams",
  tags,
  summary: "Create a team",
  description:
    "An agent that may create teams becomes its only owner. A workspace admin names an active agent of the workspace as owner (`ownerId`).",
  request: { body: body(teamInput) },
  responses: { 201: json(oneTeam, "The new team") },
} satisfies Operation;

export const GET_TEAM = {
  method: "get",
  path: "/teams/{id}",
  tags,
  summary: "One team",
  request: { params: teamParam },
  responses: { 200: json(oneTeam, "The team") },
} satisfies Operation;

export const UPDATE_TEAM = {
  method: "patch",
  path: "/teams/{id}",
  tags,
  summary: "Edit a team's name or description (owner, manager or admin)",
  request: { params: teamParam, body: body(teamPatch) },
  responses: { 200: json(oneTeam, "The changed team") },
} satisfies Operation;
