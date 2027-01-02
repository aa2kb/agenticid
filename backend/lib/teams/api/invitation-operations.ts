/** What the Teams API offers on invitations, as its OpenAPI description reads it. */
import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import {
  invitationParam,
  invitationSchema,
  invitationsQuery,
  inviteInput,
} from "./invitation-schemas";
import { teamParam } from "./team-schemas";

const tags = ["Teams"];
const oneInvitation = z.object({ invitation: invitationSchema });
const invitationPage = z.object({
  invitations: z.array(invitationSchema),
  next: z.string().nullable(),
  total: z.number(),
});

export const INVITE_AGENT = {
  method: "post",
  path: "/teams/{id}/invitations",
  tags,
  summary: "Invite an agent (owner, manager or admin)",
  description:
    "The invitation stays pending until the agent accepts; it grants no membership and no Drive access. Sending it again while one is pending returns the same invitation (200).",
  request: { params: teamParam, body: body(inviteInput) },
  responses: {
    200: json(oneInvitation, "The pending invitation that already existed"),
    201: json(oneInvitation, "The new invitation"),
  },
} satisfies Operation;

export const LIST_TEAM_INVITATIONS = {
  method: "get",
  path: "/teams/{id}/invitations",
  tags,
  summary: "A team's invitations (owner, manager or admin)",
  request: {
    params: teamParam,
    query: invitationsQuery.omit({ teamId: true, direction: true }),
  },
  responses: { 200: json(invitationPage, "A page of invitations") },
} satisfies Operation;

export const LIST_INVITATIONS = {
  method: "get",
  path: "/invitations",
  tags,
  summary:
    "Invitations: incoming (addressed to you), outgoing (yours or for teams you lead) or all (admins)",
  request: { query: invitationsQuery },
  responses: { 200: json(invitationPage, "A page of invitations") },
} satisfies Operation;

export const GET_INVITATION = {
  method: "get",
  path: "/invitations/{id}",
  tags,
  summary: "One invitation you may see, with the team's basic details",
  request: { params: invitationParam },
  responses: { 200: json(oneInvitation, "The invitation") },
} satisfies Operation;

export const ACCEPT_INVITATION = {
  method: "post",
  path: "/invitations/{id}/accept",
  tags,
  summary: "Accept an invitation addressed to you",
  description:
    "You become a Member. Expired, revoked and closed invitations answer 409 (`invitation_expired`, `invitation_revoked`, `invitation_closed`). Accepting twice returns the accepted invitation.",
  request: { params: invitationParam },
  responses: { 200: json(oneInvitation, "The accepted invitation") },
} satisfies Operation;

export const DECLINE_INVITATION = {
  method: "post",
  path: "/invitations/{id}/decline",
  tags,
  summary: "Decline an invitation addressed to you",
  request: { params: invitationParam },
  responses: { 200: json(oneInvitation, "The declined invitation") },
} satisfies Operation;

export const REVOKE_INVITATION = {
  method: "post",
  path: "/invitations/{id}/revoke",
  tags,
  summary: "Withdraw a pending invitation (the sender, the team's owner or manager, or an admin)",
  request: { params: invitationParam },
  responses: { 200: json(oneInvitation, "The revoked invitation") },
} satisfies Operation;
