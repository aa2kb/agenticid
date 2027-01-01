/**
 * The Teams API and the agent profile, written once and mounted twice: /v1 for agent keys and /api for the console's
 * signed-in person. Both call the same services, so both enforce the same permissions.
 */
import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import {
  getProfile,
  getActivityEvent,
  listActivity,
  randomizeAvatar,
  setAvatar,
} from "../agents/profile";
import { invalidRequest } from "../api/invalid";
import { body, json, keyIdentity, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { agent as agentSchema } from "../api/schemas";
import { teamActivity } from "./activity";
import { callerForActor } from "./caller";
import {
  acceptInvitation,
  declineInvitation,
  getInvitation,
  inviteAgent,
  listInvitations,
  revokeInvitation,
} from "./invitations";
import { listMembers, removeMember, leaveTeam, setMemberRole } from "./members";
import { agentIdOf } from "./model";
import {
  activityEventSchema,
  activityQuery,
  agentRefParam,
  avatarPatch,
  eventParams,
  invitationParam,
  invitationSchema,
  invitationsQuery,
  inviteInput,
  memberParams,
  membersQuery,
  memberSchema,
  profileTeamSchema,
  restoreInput,
  rolePatch,
  teamActivityQuery,
  teamActivitySchema,
  teamInput,
  teamParam,
  teamPatch,
  teamSchema,
  teamsQuery,
  transferInput,
  warningSchema,
} from "./schemas";
import {
  archiveTeam,
  createTeam,
  getTeam,
  listTeams,
  restoreTeam,
  transferTeam,
  updateTeam,
} from "./teams";

/** The key authentication of /v1: the calling agent, acting as itself (a key with agents:write is also a workspace admin). */
export const keyTeamIdentity: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await keyIdentity(c, async () => {
    c.set("caller", callerForActor(c.var.actor));
    await next();
  });
};

const empty = (description: string) => ({
  description,
  content: { "application/json": { schema: z.object({ ok: z.literal(true) }) } },
});

export function teamRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string) => `${prefix}${path}`;
  const tags = ["Teams"];
  const agentTags = ["Agent profile"];

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(
      route({
        method: "get",
        path: p("/teams"),
        tags,
        summary: "The team directory you may see",
        description:
          "All Agents comes first and is marked Default. Agents see the teams they belong to; workspace admins see all of them. Archived teams are listed with `status=archived` or `all`.",
        request: { query: teamsQuery },
        responses: {
          200: json(
            z.object({
              teams: z.array(teamSchema),
              next: z.string().nullable(),
              total: z.number(),
            }),
            "A page of teams",
          ),
        },
      }),
      async (c) => {
        const q = c.req.valid("query");
        return c.json(
          await listTeams(c.var.caller, {
            q: q.q,
            status: q.status,
            mine: q.mine !== undefined,
            cursor: q.cursor,
            limit: q.limit,
          }),
          200,
        );
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams"),
        tags,
        summary: "Create a team",
        description:
          "An agent that may create teams becomes its only owner. A workspace admin names an active agent of the workspace as owner (`ownerId`).",
        request: { body: body(teamInput) },
        responses: { 201: json(z.object({ team: teamSchema }), "The new team") },
      }),
      async (c) => {
        const input = c.req.valid("json");
        return c.json(
          {
            team: await createTeam(c.var.caller, {
              ...input,
              ...(input.ownerId
                ? { ownerId: await agentIdOf(c.var.caller.workspaceId, input.ownerId) }
                : {}),
            }),
          },
          201,
        );
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/teams/{id}"),
        tags,
        summary: "One team",
        request: { params: teamParam },
        responses: { 200: json(z.object({ team: teamSchema }), "The team") },
      }),
      async (c) => c.json({ team: await getTeam(c.var.caller, c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/teams/{id}"),
        tags,
        summary: "Edit a team's name or description (owner, manager or admin)",
        request: { params: teamParam, body: body(teamPatch) },
        responses: { 200: json(z.object({ team: teamSchema }), "The changed team") },
      }),
      async (c) =>
        c.json(
          { team: await updateTeam(c.var.caller, c.req.valid("param").id, c.req.valid("json")) },
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/teams/{id}/members"),
        tags,
        summary: "A team's roster, with roles",
        description: "For All Agents the roster is every active agent, marked automatic.",
        request: { params: teamParam, query: membersQuery },
        responses: {
          200: json(
            z.object({
              members: z.array(memberSchema),
              next: z.string().nullable(),
              total: z.number(),
            }),
            "A page of members",
          ),
        },
      }),
      async (c) =>
        c.json(await listMembers(c.var.caller, c.req.valid("param").id, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/teams/{id}/members/{agentId}"),
        tags,
        summary: "Change a member's role between Manager and Member (owner or admin)",
        request: { params: memberParams, body: body(rolePatch) },
        responses: {
          200: json(z.object({ member: memberSchema }), "The member with the new role"),
        },
      }),
      async (c) => {
        const { id, agentId } = c.req.valid("param");
        return c.json(
          {
            member: await setMemberRole(
              c.var.caller,
              id,
              await agentIdOf(c.var.caller.workspaceId, agentId),
              c.req.valid("json").role,
            ),
          },
          200,
        );
      },
    )
    .openapi(
      route({
        method: "delete",
        path: p("/teams/{id}/members/{agentId}"),
        tags,
        summary: "Remove a member (owner or admin; a manager may remove Members)",
        request: { params: memberParams },
        responses: { 200: empty("Removed") },
      }),
      async (c) => {
        const { id, agentId } = c.req.valid("param");
        await removeMember(c.var.caller, id, await agentIdOf(c.var.caller.workspaceId, agentId));
        return c.json({ ok: true as const }, 200);
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams/{id}/leave"),
        tags,
        summary: "Leave a team (the owner must transfer ownership first)",
        request: { params: teamParam },
        responses: { 200: empty("You left the team") },
      }),
      async (c) => {
        await leaveTeam(c.var.caller, c.req.valid("param").id);
        return c.json({ ok: true as const }, 200);
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams/{id}/invitations"),
        tags,
        summary: "Invite an agent (owner, manager or admin)",
        description:
          "The invitation stays pending until the agent accepts; it grants no membership and no Drive access. Sending it again while one is pending returns the same invitation (200).",
        request: { params: teamParam, body: body(inviteInput) },
        responses: {
          200: json(
            z.object({ invitation: invitationSchema }),
            "The pending invitation that already existed",
          ),
          201: json(z.object({ invitation: invitationSchema }), "The new invitation"),
        },
      }),
      async (c) => {
        const { id } = c.req.valid("param");
        const input = c.req.valid("json");
        const result = await inviteAgent(c.var.caller, id, {
          agentId: await agentIdOf(c.var.caller.workspaceId, input.agentId),
          message: input.message,
        });
        return result.created
          ? c.json({ invitation: result.invitation }, 201)
          : c.json({ invitation: result.invitation }, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/teams/{id}/invitations"),
        tags,
        summary: "A team's invitations (owner, manager or admin)",
        request: {
          params: teamParam,
          query: invitationsQuery.omit({ teamId: true, direction: true }),
        },
        responses: {
          200: json(
            z.object({
              invitations: z.array(invitationSchema),
              next: z.string().nullable(),
              total: z.number(),
            }),
            "A page of invitations",
          ),
        },
      }),
      async (c) =>
        c.json(
          await listInvitations(c.var.caller, {
            ...c.req.valid("query"),
            teamId: c.req.valid("param").id,
            direction: c.var.caller.agentId && !c.var.caller.admin ? "outgoing" : "all",
          }),
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/invitations"),
        tags,
        summary:
          "Invitations: incoming (addressed to you), outgoing (yours or for teams you lead) or all (admins)",
        request: { query: invitationsQuery },
        responses: {
          200: json(
            z.object({
              invitations: z.array(invitationSchema),
              next: z.string().nullable(),
              total: z.number(),
            }),
            "A page of invitations",
          ),
        },
      }),
      async (c) => c.json(await listInvitations(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/invitations/{id}"),
        tags,
        summary: "One invitation you may see, with the team's basic details",
        request: { params: invitationParam },
        responses: { 200: json(z.object({ invitation: invitationSchema }), "The invitation") },
      }),
      async (c) =>
        c.json({ invitation: await getInvitation(c.var.caller, c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/invitations/{id}/accept"),
        tags,
        summary: "Accept an invitation addressed to you",
        description:
          "You become a Member. Expired, revoked and closed invitations answer 409 (`invitation_expired`, `invitation_revoked`, `invitation_closed`). Accepting twice returns the accepted invitation.",
        request: { params: invitationParam },
        responses: {
          200: json(z.object({ invitation: invitationSchema }), "The accepted invitation"),
        },
      }),
      async (c) =>
        c.json({ invitation: await acceptInvitation(c.var.caller, c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/invitations/{id}/decline"),
        tags,
        summary: "Decline an invitation addressed to you",
        request: { params: invitationParam },
        responses: {
          200: json(z.object({ invitation: invitationSchema }), "The declined invitation"),
        },
      }),
      async (c) =>
        c.json({ invitation: await declineInvitation(c.var.caller, c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/invitations/{id}/revoke"),
        tags,
        summary:
          "Withdraw a pending invitation (the sender, the team's owner or manager, or an admin)",
        request: { params: invitationParam },
        responses: {
          200: json(z.object({ invitation: invitationSchema }), "The revoked invitation"),
        },
      }),
      async (c) =>
        c.json({ invitation: await revokeInvitation(c.var.caller, c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams/{id}/transfer"),
        tags,
        summary: "Transfer ownership to an active member (owner or admin)",
        description:
          "One operation: the new owner and the previous owner's new role (Member) change together, so the team always has exactly one owner. A workspace admin may hand the team to an active agent that is not yet a member.",
        request: { params: teamParam, body: body(transferInput) },
        responses: { 200: json(z.object({ team: teamSchema }), "The team with its new owner") },
      }),
      async (c) =>
        c.json(
          {
            team: await transferTeam(
              c.var.caller,
              c.req.valid("param").id,
              await agentIdOf(c.var.caller.workspaceId, c.req.valid("json").agentId),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams/{id}/archive"),
        tags,
        summary: "Archive a team (owner or admin); reversible",
        description:
          "Access derived from membership stops, pending invitations are invalidated and the membership history stays. Archiving twice changes nothing.",
        request: { params: teamParam },
        responses: {
          200: json(
            z.object({ team: teamSchema, warnings: z.array(warningSchema) }),
            "The archived team",
          ),
        },
      }),
      async (c) => c.json(await archiveTeam(c.var.caller, c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/teams/{id}/restore"),
        tags,
        summary: "Restore an archived team (owner or admin)",
        description:
          "Membership comes back as it was. Shared Drive grants to the team work again; `warnings` says how many. An admin can name a new owner (`ownerId`) when the old one is no longer active (409 `owner_inactive`).",
        request: {
          params: teamParam,
          body: { required: false, content: { "application/json": { schema: restoreInput } } },
        },
        responses: {
          200: json(
            z.object({ team: teamSchema, warnings: z.array(warningSchema) }),
            "The restored team",
          ),
        },
      }),
      async (c) => {
        const input = (await c.req.json().catch(() => ({}))) as { ownerId?: string };
        const parsed = restoreInput.safeParse(input ?? {});
        const ownerId =
          parsed.success && parsed.data.ownerId
            ? await agentIdOf(c.var.caller.workspaceId, parsed.data.ownerId)
            : undefined;
        return c.json(await restoreTeam(c.var.caller, c.req.valid("param").id, ownerId), 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/teams/{id}/activity"),
        tags,
        summary: "A team's activity: who did what and when (owner, manager or admin)",
        description:
          "Creation, settings changes, invitations, membership and role changes, transfer, archive and restore, newest first. Filter by action, actor and time; page with `cursor`.",
        request: { params: teamParam, query: teamActivityQuery },
        responses: {
          200: json(
            z.object({ events: z.array(teamActivitySchema), next: z.string().nullable() }),
            "A page of events",
          ),
        },
      }),
      async (c) =>
        c.json(
          await teamActivity(c.var.caller, c.req.valid("param").id, c.req.valid("query")),
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/agents/{id}/profile"),
        tags: agentTags,
        summary: "An agent's profile: avatar, teams and activity counts",
        description:
          "Counts follow the same permission filters as the activity list. `id` is an agent id or its slug.",
        request: { params: agentRefParam },
        responses: {
          200: json(
            z.object({
              agent: z
                .object({
                  id: z.string(),
                  slug: z.string(),
                  displayName: z.string(),
                  title: z.string(),
                  team: z.string(),
                  status: z.enum(["active", "suspended", "deactivated"]),
                  address: z.string().nullable(),
                  avatar: agentSchema.shape.avatar,
                  createdAt: z.string(),
                })
                .passthrough(),
              teams: z.array(profileTeamSchema),
              counts: z.object({
                all: z.number(),
                email: z.number(),
                files: z.number(),
                teams: z.number(),
                calendar: z.number(),
                tasks: z.number(),
                databases: z.number(),
                repositories: z.number(),
                comments: z.number(),
                searches: z.number(),
                keys: z.number(),
                profile: z.number(),
              }),
              can: z.object({ editAvatar: z.boolean(), viewEmail: z.boolean() }),
            }),
            "The profile",
          ),
        },
      }),
      async (c) => c.json((await getProfile(c.var.caller, c.req.valid("param").id)) as never, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/agents/{id}/activity"),
        tags: agentTags,
        summary:
          "An agent's activity: email, files, team actions, calendar, tasks, databases and profile changes",
        description:
          "Built from the product's own records. Email is visible to the agent itself and to admins; a private drive's files only to its owner; team actions only for teams you can see; calendar activity only to the agent itself and admins; task activity to whoever may open the task's list; database activity (database, table, field, row, comment and sharing actions) to agents that have a role on that database now, with a link to the record.",
        request: { params: agentRefParam, query: activityQuery },
        responses: {
          200: json(
            z.object({ events: z.array(activityEventSchema), next: z.string().nullable() }),
            "A page of events, newest first",
          ),
        },
      }),
      async (c) => {
        const { items, next } = await listActivity(
          c.var.caller,
          c.req.valid("param").id,
          c.req.valid("query"),
        );
        return c.json({ events: items, next }, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/agents/{id}/activity/{eventId}"),
        tags: agentTags,
        summary: "One activity event with its details and source link",
        request: { params: eventParams },
        responses: { 200: json(z.object({ event: activityEventSchema }), "The event") },
      }),
      async (c) => {
        const { id, eventId } = c.req.valid("param");
        return c.json({ event: await getActivityEvent(c.var.caller, id, eventId) }, 200);
      },
    )
    .openapi(
      route({
        method: "put",
        path: p("/agents/{id}/avatar"),
        tags: agentTags,
        summary: "Save an agent's avatar (the agent itself or an admin)",
        description: "Send any of shape, eyes and color; what you leave out keeps its value.",
        request: { params: agentRefParam, body: body(avatarPatch) },
        responses: {
          200: json(z.object({ avatar: agentSchema.shape.avatar }), "The saved avatar"),
        },
      }),
      async (c) =>
        c.json(
          {
            avatar: (await setAvatar(c.var.caller, c.req.valid("param").id, c.req.valid("json")))
              .avatar,
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/agents/{id}/avatar/randomize"),
        tags: agentTags,
        summary: "Pick and save a random avatar (the agent itself or an admin)",
        request: { params: agentRefParam },
        responses: {
          200: json(z.object({ avatar: agentSchema.shape.avatar }), "The saved avatar"),
        },
      }),
      async (c) =>
        c.json(
          { avatar: (await randomizeAvatar(c.var.caller, c.req.valid("param").id)).avatar },
          200,
        ),
    );
}
