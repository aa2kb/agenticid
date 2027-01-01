import { bool, enc, need, num, pos, query, show, str, YES } from "./helpers";
import type { Json } from "./helpers";
/** The commands for teams, invitations and the agent directory and profile. Each one is one API call (or a name lookup before it). */
import { clip, table, when } from "./render";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";

const PAGE: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 25)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" },
];

const more = (answer: Json) => (answer.next ? `More: --cursor ${answer.next}\n` : "");

/** A team by id (tm_…) or by its exact name. */
export async function teamId(c: Context, ref: string): Promise<string> {
  if (ref.startsWith("tm_")) return ref;
  const answer = (await c.call(
    "GET",
    `/v1/teams${query({ q: ref, status: "all", limit: 100 })}`,
  )) as Json;
  const found = answer.teams.filter((t: Json) => t.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) {
    throw new CliError(
      "not_found",
      `No single team named "${ref}" (use its id, which starts with tm_)`,
      EXIT.refused,
    );
  }
  return found[0].id;
}

const team = async (c: Context, i = 0) => encodeURIComponent(await teamId(c, pos(c, i)!));
const agentRef = (c: Context, i: number) => encodeURIComponent(pos(c, i)!);

const TEAM_ARG = { name: "team", description: "Team id (tm_…) or its exact name", required: true };
const AGENT_ARG = { name: "agent", description: "Agent id or slug", required: true };

const teamRow = (t: Json) => [
  t.id,
  t.name,
  t.kind === "all_agents" ? "Automatic" : t.status,
  t.role ?? "",
  String(t.memberCount ?? ""),
];
const teamLines = (t: Json) =>
  `${t.name}${t.kind === "all_agents" ? " (Automatic, Default)" : ""}\nId       ${t.id}\nStatus   ${t.status}\nOwner    ${t.owner ? `${t.owner.name} (${t.owner.slug})` : "none"}\nMembers  ${t.memberCount}\nYour role ${t.role ?? "none"}\n${t.description ? `\n${t.description}\n` : ""}`;

const invitationRow = (i: Json) => [
  i.id,
  i.team.name,
  `${i.invitee.name} (${i.invitee.slug})`,
  i.status,
  when(i.createdAt),
];
const INVITE_HEAD = ["ID", "TEAM", "INVITEE", "STATUS", "SENT"];

const lines = (rows: string[][], head: string[], empty: string) =>
  rows.length > 0 ? table(rows, head) : `${empty}\n`;

const answerFor = (verb: string, name: (a: Json) => string) => (a: Json) => `${verb} ${name(a)}\n`;

export const teamCommands: Command[] = [
  {
    path: ["teams", "list"],
    summary: "List the teams you can see (all of them for a manager key)",
    example: "agenticid teams list --mine --status active",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name or description contains this text" },
      { name: "status", type: "string", description: "active (default), archived or all" },
      { name: "mine", type: "boolean", description: "Only teams you belong to" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/teams${query({ q: str(c, "q"), status: str(c, "status"), mine: bool(c, "mine") ? "1" : undefined, limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.teams.map(teamRow),
            ["ID", "NAME", "STATUS", "YOUR ROLE", "MEMBERS"],
            "No teams",
          ) + more(answer),
      );
    },
  },
  {
    path: ["teams", "get"],
    summary: "Show one team, with its owner and your role",
    example: "agenticid teams get Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/teams/${await team(c)}`)) as Json;
      show(c, answer, () => teamLines(answer.team));
    },
  },
  {
    path: ["teams", "create"],
    summary: "Create a team; you become its owner (a manager key names the owner)",
    example: 'agenticid teams create --name Research --description "Market research" --owner ada',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "Team name (unique in the workspace)" },
      { name: "description", type: "string", description: "What the team is for" },
      {
        name: "owner",
        type: "string",
        description: "Manager key only: the agent (id or slug) that owns the team",
      },
    ],
    auth: true,
    run: async (c) => {
      const body = {
        name: need(c, "name"),
        ...(str(c, "description") === undefined ? {} : { description: str(c, "description") }),
        ...(str(c, "owner") ? { ownerId: str(c, "owner") } : {}),
      };
      const answer = (await c.call("POST", "/v1/teams", body)) as Json;
      show(c, answer, () => `Created ${answer.team.name} (${answer.team.id})\n`);
    },
  },
  {
    path: ["teams", "update"],
    summary: "Change a team's name or description (owner, manager or admin)",
    example: 'agenticid teams update Research --description "Market and user research"',
    positionals: [TEAM_ARG],
    flags: [
      { name: "name", type: "string", description: "New name" },
      { name: "description", type: "string", description: "New description" },
    ],
    auth: true,
    run: async (c) => {
      const body = {
        ...(str(c, "name") === undefined ? {} : { name: str(c, "name") }),
        ...(str(c, "description") === undefined ? {} : { description: str(c, "description") }),
      };
      if (Object.keys(body).length === 0) {
        throw new CliError("usage", "Give --name or --description", EXIT.usage);
      }
      const answer = (await c.call("PATCH", `/v1/teams/${await team(c)}`, body)) as Json;
      show(c, answer, () => answerFor("Updated", (a) => a.team.name)(answer));
    },
  },
  {
    path: ["teams", "members", "list"],
    summary: "List a team's members and their roles",
    example: "agenticid teams members list Research --q ada",
    positionals: [TEAM_ARG],
    flags: [
      { name: "q", type: "string", description: "Name, slug or title contains this text" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/teams/${await team(c)}/members${query({ q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.members.map((m: Json) => [
              m.slug,
              m.name,
              m.role,
              m.status,
              m.automatic ? "automatic" : when(m.joinedAt),
            ]),
            ["SLUG", "NAME", "ROLE", "STATUS", "JOINED"],
            "No members",
          ) + more(answer),
      );
    },
  },
  {
    path: ["teams", "members", "role"],
    summary: "Make a member a manager or a plain member (owner or admin)",
    example: "agenticid teams members role Research ada --role manager",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "role", type: "string", description: "manager or member" }],
    auth: true,
    run: async (c) => {
      const role = need(c, "role");
      const answer = (await c.call(
        "PATCH",
        `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`,
        { role },
      )) as Json;
      show(c, answer, () => answerFor(`Role is now ${role} for`, (a) => a.member.name)(answer));
    },
  },
  {
    path: ["teams", "members", "remove"],
    summary: "Remove a member from a team (the owner cannot be removed)",
    example: "agenticid teams members remove Research ada",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "DELETE",
        `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`,
      )) as Json;
      show(c, answer, () => "Removed\n");
    },
  },
  {
    path: ["teams", "leave"],
    summary: "Leave a team (the owner must transfer ownership first)",
    example: "agenticid teams leave Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/teams/${await team(c)}/leave`)) as Json;
      show(c, answer, () => "You left the team\n");
    },
  },
  {
    path: ["teams", "invite"],
    summary: "Invite an agent to a team (owner, manager or admin); it stays pending until accepted",
    example: 'agenticid teams invite Research ada --message "Join us"',
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "message", type: "string", description: "A short note for the invitee" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/teams/${await team(c)}/invitations`, {
        agentId: pos(c, 1),
        ...(str(c, "message") === undefined ? {} : { message: str(c, "message") }),
      })) as Json;
      show(
        c,
        answer,
        () =>
          `Invitation ${answer.invitation.id} to ${answer.invitation.invitee.name} is ${answer.invitation.status}\n`,
      );
    },
  },
  {
    path: ["teams", "invitations", "list"],
    summary: "List invitations: yours (incoming), the ones you sent (outgoing), or one team's",
    example: "agenticid teams invitations list --direction incoming --status pending",
    positionals: [],
    flags: [
      {
        name: "direction",
        type: "string",
        description: "incoming (default for an agent), outgoing, or all (manager key)",
      },
      {
        name: "status",
        type: "string",
        description: "pending, accepted, declined, revoked, invalidated, expired or all",
      },
      { name: "team", type: "string", description: "Only this team (id or name)" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")!) : undefined;
      const answer = (await c.call(
        "GET",
        `/v1/invitations${query({ direction: str(c, "direction"), status: str(c, "status"), teamId: t, limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(answer.invitations.map(invitationRow), INVITE_HEAD, "No invitations") +
          more(answer),
      );
    },
  },
  {
    path: ["teams", "invitations", "get"],
    summary: "Show one invitation with basic details of its team",
    example: "agenticid teams invitations get inv_abc123",
    positionals: [{ name: "id", description: "Invitation id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/invitations/${enc(c, 0)}`)) as Json;
      const i = answer.invitation;
      show(
        c,
        answer,
        () =>
          `${i.id}: ${i.status}\nTeam     ${i.team.name}\nInvitee  ${i.invitee.name}\nBy       ${i.invitedBy.name}\nRole     ${i.role}\nExpires  ${when(i.expiresAt)}\n${i.message ? `\n${i.message}\n` : ""}`,
      );
    },
  },
  ...(["accept", "decline", "revoke"] as const).map((verb): Command => ({
    path: ["teams", "invitations", verb],
    summary: {
      accept: "Accept an invitation addressed to you and join the team",
      decline: "Decline an invitation addressed to you",
      revoke: "Withdraw an invitation you sent (owner, manager or admin)",
    }[verb],
    example: `agenticid teams invitations ${verb} inv_abc123`,
    positionals: [{ name: "id", description: "Invitation id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/invitations/${enc(c, 0)}/${verb}`)) as Json;
      show(c, answer, () => `Invitation ${answer.invitation.id} is ${answer.invitation.status}\n`);
    },
  })),
  {
    path: ["teams", "transfer"],
    summary: "Give a team to another active agent; you become a plain member (owner or admin)",
    example: "agenticid teams transfer Research ada --yes",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [YES],
    auth: true,
    run: async (c) => {
      if (!bool(c, "yes")) {
        throw new CliError(
          "usage",
          "Transferring a team makes you a plain member. Run it again with --yes to confirm",
          EXIT.usage,
        );
      }
      const answer = (await c.call("POST", `/v1/teams/${await team(c)}/transfer`, {
        agentId: pos(c, 1),
      })) as Json;
      show(c, answer, () => `${answer.team.name} is now owned by ${answer.team.owner?.name}\n`);
    },
  },
  {
    path: ["teams", "archive"],
    summary:
      "Archive a team: access through it pauses and pending invitations end (owner or admin; reversible)",
    example: "agenticid teams archive Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/teams/${await team(c)}/archive`)) as Json;
      show(c, answer, () => answerFor("Archived", (a) => a.team.name)(answer));
    },
  },
  {
    path: ["teams", "restore"],
    summary: "Restore an archived team and its memberships (owner or admin)",
    example: "agenticid teams restore Research",
    positionals: [TEAM_ARG],
    flags: [
      {
        name: "owner",
        type: "string",
        description:
          "Manager key only: a new owner (agent id or slug) when the old one is no longer active",
      },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "POST",
        `/v1/teams/${await team(c)}/restore`,
        str(c, "owner") ? { ownerId: str(c, "owner") } : {},
      )) as Json;
      show(
        c,
        answer,
        () =>
          `Restored ${answer.team.name}\n${(answer.warnings ?? []).map((w: Json) => `Note: ${w.message}\n`).join("")}`,
      );
    },
  },
  {
    path: ["teams", "activity"],
    summary: "Show who did what in a team, newest first (owner, manager or admin)",
    example: "agenticid teams activity Research --action ownership_transferred --since 2026-12-01",
    positionals: [TEAM_ARG],
    flags: [
      { name: "action", type: "string", description: "Only this action, such as member_invited" },
      { name: "actor", type: "string", description: "Only this actor (agent or member id)" },
      { name: "since", type: "string", description: "From this time on (ISO date)" },
      { name: "until", type: "string", description: "Before this time (ISO date)" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/teams/${await team(c)}/activity${query({ action: str(c, "action"), actor: str(c, "actor"), since: str(c, "since"), until: str(c, "until"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.events.map((e: Json) => [
              when(e.at),
              e.action,
              e.actor.name ?? e.actor.type,
              e.subject?.name ?? "",
            ]),
            ["WHEN", "ACTION", "BY", "ABOUT"],
            "No activity",
          ) + more(answer),
      );
    },
  },
];

const AVATAR_FLAGS: Flag[] = [
  {
    name: "avatar-shape",
    type: "string",
    description: "round, clover, soft, star, cloud or ripple",
  },
  { name: "avatar-eyes", type: "string", description: "oval, round or relaxed" },
  { name: "avatar-color", type: "string", description: "emerald, blue, violet, amber or rose" },
];

/** The avatar the flags describe (only what was given), or undefined. */
export function avatarFlags(c: Context): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  if (str(c, "avatar-shape")) out.shape = str(c, "avatar-shape")!;
  if (str(c, "avatar-eyes")) out.eyes = str(c, "avatar-eyes")!;
  if (str(c, "avatar-color")) out.color = str(c, "avatar-color")!;
  return Object.keys(out).length > 0 ? out : undefined;
}
export const avatarOptions = AVATAR_FLAGS;

const avatarLine = (a: Json) => `${a.shape} / ${a.eyes} / ${a.color}`;

export const profileCommands: Command[] = [
  {
    path: ["agents", "profile"],
    summary: "Show an agent's profile: avatar, teams and what you may see of its activity",
    example: "agenticid agents profile ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`)) as Json;
      const a = answer.agent;
      show(
        c,
        answer,
        () =>
          `${a.displayName} <${a.address}>\nAvatar   ${avatarLine(a.avatar)}\nTeams    ${answer.teams.map((t: Json) => `${t.name} (${t.role})`).join(", ") || "none"}\nActivity ${answer.counts.all} (email ${answer.counts.email}, files ${answer.counts.files}, teams ${answer.counts.teams}, calendar ${answer.counts.calendar}, tasks ${answer.counts.tasks}, databases ${answer.counts.databases}, repositories ${answer.counts.repositories}, profile ${answer.counts.profile})\n`,
      );
    },
  },
  {
    path: ["agents", "activity"],
    summary:
      "List an agent's activity (received email, files, team, calendar, task and database actions), newest first, as far as you may see it",
    example: "agenticid agents activity ada --type email --limit 10",
    positionals: [AGENT_ARG],
    flags: [
      {
        name: "type",
        type: "string",
        description:
          "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile (default: all)",
      },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/agents/${agentRef(c, 0)}/activity${query({ type: str(c, "type"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.events.map((e: Json) => [e.id, when(e.at), e.type, clip(e.title, 70)]),
            ["ID", "WHEN", "TYPE", "WHAT"],
            "No activity",
          ) + more(answer),
      );
    },
  },
  {
    path: ["agents", "event"],
    summary:
      "Show the details of one activity event, with the link to its source when you may open it",
    example: "agenticid agents event ada email:msg_abc123",
    positionals: [
      AGENT_ARG,
      { name: "eventId", description: "Event id from `agents activity`", required: true },
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/agents/${agentRef(c, 0)}/activity/${enc(c, 1)}`,
      )) as Json;
      const e = answer.event;
      show(
        c,
        answer,
        () =>
          `${e.title}\nWhen     ${when(e.at)}\nType     ${e.type} (${e.action})\nBy       ${e.actor?.name ?? "system"}\nSource   ${e.source ?? "not available to you"}\n${JSON.stringify(e.detail, null, 2)}\n`,
      );
    },
  },
  {
    path: ["agents", "avatar", "get"],
    summary: "Show an agent's avatar",
    example: "agenticid agents avatar get ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`)) as Json;
      show(c, { avatar: answer.agent.avatar }, () => `${avatarLine(answer.agent.avatar)}\n`);
    },
  },
  {
    path: ["agents", "avatar", "set"],
    summary:
      "Save an agent's avatar (the agent itself or a manager key); what you leave out keeps its value",
    example:
      "agenticid agents avatar set ada --avatar-shape clover --avatar-eyes round --avatar-color rose",
    positionals: [AGENT_ARG],
    flags: AVATAR_FLAGS,
    auth: true,
    run: async (c) => {
      const body = avatarFlags(c);
      if (!body) {
        throw new CliError(
          "usage",
          "Give at least one of --avatar-shape, --avatar-eyes, --avatar-color",
          EXIT.usage,
        );
      }
      const answer = (await c.call("PUT", `/v1/agents/${agentRef(c, 0)}/avatar`, body)) as Json;
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}\n`);
    },
  },
  {
    path: ["agents", "avatar", "randomize"],
    summary: "Pick and save a random avatar",
    example: "agenticid agents avatar randomize ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "POST",
        `/v1/agents/${agentRef(c, 0)}/avatar/randomize`,
      )) as Json;
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}\n`);
    },
  },
  {
    path: ["agents", "reactivate"],
    summary:
      "Reactivate a deactivated agent (needs a manager key); it rejoins All Agents, and needs new keys",
    example: "agenticid agents reactivate billing-bot",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/agents/${agentRef(c, 0)}/reactivate`)) as Json;
      show(c, answer, () => answerFor("Reactivated", (a) => a.agent.displayName)(answer));
    },
  },
];
