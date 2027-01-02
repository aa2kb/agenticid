/** What the Teams API offers on a team's life: ownership, archive, restore and activity, as OpenAPI reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { teamActivityQuery, teamActivitySchema } from "./activity-schemas";
import { restoreInput, teamParam, teamSchema, transferInput, warningSchema } from "./team-schemas";

const tags = ["Teams"];
const teamWithWarnings = z.object({ team: teamSchema, warnings: z.array(warningSchema) });
const eventPage = z.object({ events: z.array(teamActivitySchema), next: z.string().nullable() });

export const TRANSFER_TEAM = {
  method: "post",
  path: "/teams/{id}/transfer",
  tags,
  summary: "Transfer ownership to an active member (owner or admin)",
  description:
    "One operation: the new owner and the previous owner's new role (Member) change together, so the team always has exactly one owner. A workspace admin may hand the team to an active agent that is not yet a member.",
  request: { params: teamParam, body: body(transferInput) },
  responses: { 200: json(z.object({ team: teamSchema }), "The team with its new owner") },
} satisfies Operation;

export const ARCHIVE_TEAM = {
  method: "post",
  path: "/teams/{id}/archive",
  tags,
  summary: "Archive a team (owner or admin); reversible",
  description:
    "Access derived from membership stops, pending invitations are invalidated and the membership history stays. Archiving twice changes nothing.",
  request: { params: teamParam },
  responses: { 200: json(teamWithWarnings, "The archived team") },
} satisfies Operation;

export const RESTORE_TEAM = {
  method: "post",
  path: "/teams/{id}/restore",
  tags,
  summary: "Restore an archived team (owner or admin)",
  description:
    "Membership comes back as it was. Shared Drive grants to the team work again; `warnings` says how many. An admin can name a new owner (`ownerId`) when the old one is no longer active (409 `owner_inactive`).",
  request: {
    params: teamParam,
    body: { required: false, content: { "application/json": { schema: restoreInput } } },
  },
  responses: { 200: json(teamWithWarnings, "The restored team") },
} satisfies Operation;

export const LIST_TEAM_ACTIVITY = {
  method: "get",
  path: "/teams/{id}/activity",
  tags,
  summary: "A team's activity: who did what and when (owner, manager or admin)",
  description:
    "Creation, settings changes, invitations, membership and role changes, transfer, archive and restore, newest first. Filter by action, actor and time; page with `cursor`.",
  request: { params: teamParam, query: teamActivityQuery },
  responses: { 200: json(eventPage, "A page of events") },
} satisfies Operation;
