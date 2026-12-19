#!/usr/bin/env node

// cli/src/bin.ts
import { constants } from "node:fs";
import { open, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";

// cli/src/types.ts
var CliError = class extends Error {
  constructor(code, message, exit) {
    super(message);
    this.code = code;
    this.exit = exit;
  }
  code;
  exit;
};
var EXIT = { ok: 0, usage: 1, signIn: 2, refused: 3, network: 4 };

// cli/src/args.ts
var GLOBAL_FLAGS = [
  { name: "json", type: "boolean", description: "Print JSON (the default when output is piped)" },
  { name: "profile", type: "string", description: "Which saved sign-in to use (overrides AGENTICID_PROFILE, current .agenticid and default)" },
  { name: "api-url", type: "string", description: "API address (default: https://app.agenticid.cloud, or AGENTICID_API_URL)" },
  { name: "help", type: "boolean", short: "h", description: "Show help for this command" }
];
var usage = (message) => new CliError("usage", message, EXIT.usage);
function parseArgs(args, flags) {
  const known = new Map(flags.map((f) => [f.name, f]));
  const shorts = new Map(flags.filter((f) => f.short).map((f) => [f.short, f]));
  const parsed = { positionals: [], flags: {} };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") {
      parsed.positionals.push(...args.slice(i + 1));
      break;
    }
    let flag;
    let inline;
    let negated = false;
    if (arg.startsWith("--")) {
      const [rawName, ...rest] = arg.slice(2).split("=");
      let name = rawName;
      if (rest.length) inline = rest.join("=");
      if (!known.has(name) && name.startsWith("no-") && known.get(name.slice(3))?.type === "boolean") {
        name = name.slice(3);
        negated = true;
      }
      flag = known.get(name);
      if (!flag) throw usage(`Unknown flag --${rawName}`);
    } else if (arg.length === 2 && arg.startsWith("-") && !/^-\d/.test(arg)) {
      flag = shorts.get(arg.slice(1));
      if (!flag) throw usage(`Unknown flag ${arg}`);
    } else {
      parsed.positionals.push(arg);
      continue;
    }
    if (flag.type === "boolean") {
      if (inline !== void 0 && !["true", "false"].includes(inline)) throw usage(`--${flag.name} takes no value`);
      parsed.flags[flag.name] = negated ? false : inline !== "false";
      continue;
    }
    const value = inline ?? args[++i];
    if (value === void 0 || inline === void 0 && value.startsWith("--")) throw usage(`--${flag.name} needs a value`);
    if (flag.type === "number") {
      const n = Number(value);
      if (!Number.isFinite(n) || !Number.isInteger(n)) throw usage(`--${flag.name} must be a whole number`);
      parsed.flags[flag.name] = n;
    } else if (flag.type === "list") {
      const list2 = parsed.flags[flag.name] ?? [];
      parsed.flags[flag.name] = [...list2, ...value.split(",").map((s) => s.trim()).filter(Boolean)];
    } else if (flag.type === "repeat") {
      parsed.flags[flag.name] = [...parsed.flags[flag.name] ?? [], value];
    } else {
      parsed.flags[flag.name] = value;
    }
  }
  return parsed;
}

// cli/src/config.ts
var DEFAULT_API_URL = "https://app.agenticid.cloud";
var file = (io2) => `${io2.configDir}/config.json`;
async function readConfig(io2) {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(await io2.readFile(file(io2))));
    return { profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : {} };
  } catch {
    return { profiles: {} };
  }
}
async function writeConfig(io2, config) {
  await io2.writeFile(file(io2), new TextEncoder().encode(`${JSON.stringify(config, null, 2)}
`));
}
async function folderProfile(io2, config) {
  if (!io2.folderFile) return;
  let name;
  try {
    const bytes2 = await io2.folderFile();
    if (!bytes2) return;
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes2));
    if (Object.keys(parsed).length !== 1 || !Object.hasOwn(parsed, "profile")) throw Error();
    name = parsed.profile;
    if (typeof name !== "string" || !name.trim() || name !== name.trim()) throw Error();
  } catch {
    throw new CliError("invalid_folder", 'Expected a readable .agenticid file containing only {"profile":"name"}', EXIT.usage);
  }
  if (!Object.hasOwn(config.profiles, name) || !config.profiles[name]?.key) {
    throw new CliError("missing_profile", "No saved sign-in for .agenticid. Run agenticid login --profile <name>", EXIT.signIn);
  }
  return name;
}

// cli/src/render.ts
var pretty = (value) => `${JSON.stringify(value, null, 2)}
`;
function table(rows, header) {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map((r) => (r[i] ?? "").length)));
  const line = (r) => r.map((cell2, i) => i === r.length - 1 ? cell2 : cell2.padEnd(widths[i])).join("  ").trimEnd();
  return `${all.map(line).join("\n")}
`;
}
var clip = (text, max) => {
  const one2 = text.replace(/\s+/g, " ").trim();
  return one2.length > max ? `${one2.slice(0, max - 1)}\u2026` : one2;
};
var when = (iso4) => iso4.replace("T", " ").replace(/:\d\d(\.\d+)?Z$/, "Z");
var person = (p) => !p ? "" : p.name ? `${p.name} <${p.address}>` : p.address;
var people = (list2) => list2.map(person).join(", ");

// cli/src/helpers.ts
var str = (c, name) => c.parsed.flags[name];
var bool = (c, name) => c.parsed.flags[name] === true;
var list = (c, name) => c.parsed.flags[name] ?? [];
var num = (c, name) => c.parsed.flags[name];
var pos = (c, i) => c.parsed.positionals[i];
var need = (c, name) => {
  const value = str(c, name);
  if (value === void 0 || value === "") throw new CliError("usage", `--${name} is required`, EXIT.usage);
  return value;
};
function show(c, data, human) {
  c.io.out(c.json ? pretty(data) : human());
}
var query = (params) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};
function confirmed(c, what) {
  if (!bool(c, "yes")) throw new CliError("usage", `${what} cannot be undone. Run it again with --yes to confirm`, EXIT.usage);
}
var YES = { name: "yes", type: "boolean", description: "Confirm (needed because this cannot be undone)" };
function enc(c, i) {
  const value = pos(c, i);
  if (!value) throw new CliError("usage", "Missing argument", EXIT.usage);
  return encodeURIComponent(value);
}
async function agentId(c, ref) {
  if (/^ag_/.test(ref)) return ref;
  const { agents } = await c.call("GET", `/v1/agents${query({ q: ref.split("@")[0].split(".")[0], limit: 200 })}`);
  const found = agents.find((a) => a.slug === ref || a.address === ref);
  if (!found) throw new CliError("not_found", `No agent "${ref}" in your workspace`, EXIT.refused);
  return found.id;
}

// cli/src/teams-commands.ts
var PAGE = [
  { name: "limit", type: "number", description: "How many (default 25)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var more = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
async function teamId(c, ref) {
  if (/^tm_/.test(ref)) return ref;
  const answer = await c.call("GET", `/v1/teams${query({ q: ref, status: "all", limit: 100 })}`);
  const found = answer.teams.filter((t) => t.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) throw new CliError("not_found", `No single team named "${ref}" (use its id, which starts with tm_)`, EXIT.refused);
  return found[0].id;
}
var team = async (c, i = 0) => encodeURIComponent(await teamId(c, pos(c, i)));
var agentRef = (c, i) => encodeURIComponent(pos(c, i));
var TEAM_ARG = { name: "team", description: "Team id (tm_\u2026) or its exact name", required: true };
var AGENT_ARG = { name: "agent", description: "Agent id or slug", required: true };
var teamRow = (t) => [t.id, t.name, t.kind === "all_agents" ? "Automatic" : t.status, t.role ?? "", String(t.memberCount ?? "")];
var teamLines = (t) => `${t.name}${t.kind === "all_agents" ? " (Automatic, Default)" : ""}
Id       ${t.id}
Status   ${t.status}
Owner    ${t.owner ? `${t.owner.name} (${t.owner.slug})` : "none"}
Members  ${t.memberCount}
Your role ${t.role ?? "none"}
${t.description ? `
${t.description}
` : ""}`;
var invitationRow = (i) => [i.id, i.team.name, `${i.invitee.name} (${i.invitee.slug})`, i.status, when(i.createdAt)];
var INVITE_HEAD = ["ID", "TEAM", "INVITEE", "STATUS", "SENT"];
var lines = (rows, head, empty) => rows.length ? table(rows, head) : `${empty}
`;
var answerFor = (verb, name) => (a) => `${verb} ${name(a)}
`;
var teamCommands = [
  {
    path: ["teams", "list"],
    summary: "List the teams you can see (all of them for a manager key)",
    example: "agenticid teams list --mine --status active",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name or description contains this text" },
      { name: "status", type: "string", description: "active (default), archived or all" },
      { name: "mine", type: "boolean", description: "Only teams you belong to" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/teams${query({ q: str(c, "q"), status: str(c, "status"), mine: bool(c, "mine") ? "1" : void 0, limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines(answer.teams.map(teamRow), ["ID", "NAME", "STATUS", "YOUR ROLE", "MEMBERS"], "No teams") + more(answer));
    }
  },
  {
    path: ["teams", "get"],
    summary: "Show one team, with its owner and your role",
    example: "agenticid teams get Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/teams/${await team(c)}`);
      show(c, answer, () => teamLines(answer.team));
    }
  },
  {
    path: ["teams", "create"],
    summary: "Create a team; you become its owner (a manager key names the owner)",
    example: 'agenticid teams create --name Research --description "Market research" --owner ada',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "Team name (unique in the workspace)" },
      { name: "description", type: "string", description: "What the team is for" },
      { name: "owner", type: "string", description: "Manager key only: the agent (id or slug) that owns the team" }
    ],
    auth: true,
    run: async (c) => {
      const body = { name: need(c, "name"), ...str(c, "description") !== void 0 ? { description: str(c, "description") } : {}, ...str(c, "owner") ? { ownerId: str(c, "owner") } : {} };
      const answer = await c.call("POST", "/v1/teams", body);
      show(c, answer, () => `Created ${answer.team.name} (${answer.team.id})
`);
    }
  },
  {
    path: ["teams", "update"],
    summary: "Change a team's name or description (owner, manager or admin)",
    example: 'agenticid teams update Research --description "Market and user research"',
    positionals: [TEAM_ARG],
    flags: [
      { name: "name", type: "string", description: "New name" },
      { name: "description", type: "string", description: "New description" }
    ],
    auth: true,
    run: async (c) => {
      const body = { ...str(c, "name") !== void 0 ? { name: str(c, "name") } : {}, ...str(c, "description") !== void 0 ? { description: str(c, "description") } : {} };
      if (!Object.keys(body).length) throw new CliError("usage", "Give --name or --description", EXIT.usage);
      const answer = await c.call("PATCH", `/v1/teams/${await team(c)}`, body);
      show(c, answer, () => answerFor("Updated", (a) => a.team.name)(answer));
    }
  },
  {
    path: ["teams", "members", "list"],
    summary: "List a team's members and their roles",
    example: "agenticid teams members list Research --q ada",
    positionals: [TEAM_ARG],
    flags: [{ name: "q", type: "string", description: "Name, slug or title contains this text" }, ...PAGE],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/teams/${await team(c)}/members${query({ q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines(answer.members.map((m) => [m.slug, m.name, m.role, m.status, m.automatic ? "automatic" : when(m.joinedAt)]), ["SLUG", "NAME", "ROLE", "STATUS", "JOINED"], "No members") + more(answer));
    }
  },
  {
    path: ["teams", "members", "role"],
    summary: "Make a member a manager or a plain member (owner or admin)",
    example: "agenticid teams members role Research ada --role manager",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "role", type: "string", description: "manager or member" }],
    auth: true,
    run: async (c) => {
      const role2 = need(c, "role");
      const answer = await c.call("PATCH", `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`, { role: role2 });
      show(c, answer, () => answerFor("Role is now " + role2 + " for", (a) => a.member.name)(answer));
    }
  },
  {
    path: ["teams", "members", "remove"],
    summary: "Remove a member from a team (the owner cannot be removed)",
    example: "agenticid teams members remove Research ada",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `/v1/teams/${await team(c)}/members/${agentRef(c, 1)}`);
      show(c, answer, () => "Removed\n");
    }
  },
  {
    path: ["teams", "leave"],
    summary: "Leave a team (the owner must transfer ownership first)",
    example: "agenticid teams leave Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/leave`);
      show(c, answer, () => "You left the team\n");
    }
  },
  {
    path: ["teams", "invite"],
    summary: "Invite an agent to a team (owner, manager or admin); it stays pending until accepted",
    example: 'agenticid teams invite Research ada --message "Join us"',
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [{ name: "message", type: "string", description: "A short note for the invitee" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/invitations`, { agentId: pos(c, 1), ...str(c, "message") !== void 0 ? { message: str(c, "message") } : {} });
      show(c, answer, () => `Invitation ${answer.invitation.id} to ${answer.invitation.invitee.name} is ${answer.invitation.status}
`);
    }
  },
  {
    path: ["teams", "invitations", "list"],
    summary: "List invitations: yours (incoming), the ones you sent (outgoing), or one team's",
    example: "agenticid teams invitations list --direction incoming --status pending",
    positionals: [],
    flags: [
      { name: "direction", type: "string", description: "incoming (default for an agent), outgoing, or all (manager key)" },
      { name: "status", type: "string", description: "pending, accepted, declined, revoked, invalidated, expired or all" },
      { name: "team", type: "string", description: "Only this team (id or name)" },
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")) : void 0;
      const answer = await c.call("GET", `/v1/invitations${query({ direction: str(c, "direction"), status: str(c, "status"), teamId: t, limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines(answer.invitations.map(invitationRow), INVITE_HEAD, "No invitations") + more(answer));
    }
  },
  {
    path: ["teams", "invitations", "get"],
    summary: "Show one invitation with basic details of its team",
    example: "agenticid teams invitations get inv_abc123",
    positionals: [{ name: "id", description: "Invitation id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/invitations/${enc(c, 0)}`);
      const i = answer.invitation;
      show(c, answer, () => `${i.id}: ${i.status}
Team     ${i.team.name}
Invitee  ${i.invitee.name}
By       ${i.invitedBy.name}
Role     ${i.role}
Expires  ${when(i.expiresAt)}
${i.message ? `
${i.message}
` : ""}`);
    }
  },
  ...["accept", "decline", "revoke"].map(
    (verb) => ({
      path: ["teams", "invitations", verb],
      summary: { accept: "Accept an invitation addressed to you and join the team", decline: "Decline an invitation addressed to you", revoke: "Withdraw an invitation you sent (owner, manager or admin)" }[verb],
      example: `agenticid teams invitations ${verb} inv_abc123`,
      positionals: [{ name: "id", description: "Invitation id", required: true }],
      flags: [],
      auth: true,
      run: async (c) => {
        const answer = await c.call("POST", `/v1/invitations/${enc(c, 0)}/${verb}`);
        show(c, answer, () => `Invitation ${answer.invitation.id} is ${answer.invitation.status}
`);
      }
    })
  ),
  {
    path: ["teams", "transfer"],
    summary: "Give a team to another active agent; you become a plain member (owner or admin)",
    example: "agenticid teams transfer Research ada --yes",
    positionals: [TEAM_ARG, AGENT_ARG],
    flags: [YES],
    auth: true,
    run: async (c) => {
      if (!bool(c, "yes")) throw new CliError("usage", "Transferring a team makes you a plain member. Run it again with --yes to confirm", EXIT.usage);
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/transfer`, { agentId: pos(c, 1) });
      show(c, answer, () => `${answer.team.name} is now owned by ${answer.team.owner?.name}
`);
    }
  },
  {
    path: ["teams", "archive"],
    summary: "Archive a team: access through it pauses and pending invitations end (owner or admin; reversible)",
    example: "agenticid teams archive Research",
    positionals: [TEAM_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/archive`);
      show(c, answer, () => answerFor("Archived", (a) => a.team.name)(answer));
    }
  },
  {
    path: ["teams", "restore"],
    summary: "Restore an archived team and its memberships (owner or admin)",
    example: "agenticid teams restore Research",
    positionals: [TEAM_ARG],
    flags: [{ name: "owner", type: "string", description: "Manager key only: a new owner (agent id or slug) when the old one is no longer active" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/teams/${await team(c)}/restore`, str(c, "owner") ? { ownerId: str(c, "owner") } : {});
      show(c, answer, () => `Restored ${answer.team.name}
${(answer.warnings ?? []).map((w) => `Note: ${w.message}
`).join("")}`);
    }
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
      ...PAGE
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/teams/${await team(c)}/activity${query({ action: str(c, "action"), actor: str(c, "actor"), since: str(c, "since"), until: str(c, "until"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines(answer.events.map((e) => [when(e.at), e.action, e.actor.name ?? e.actor.type, e.subject?.name ?? ""]), ["WHEN", "ACTION", "BY", "ABOUT"], "No activity") + more(answer));
    }
  }
];
var AVATAR_FLAGS = [
  { name: "avatar-shape", type: "string", description: "round, clover, soft, star, cloud or ripple" },
  { name: "avatar-eyes", type: "string", description: "oval, round or relaxed" },
  { name: "avatar-color", type: "string", description: "emerald, blue, violet, amber or rose" }
];
function avatarFlags(c) {
  const out = {};
  if (str(c, "avatar-shape")) out.shape = str(c, "avatar-shape");
  if (str(c, "avatar-eyes")) out.eyes = str(c, "avatar-eyes");
  if (str(c, "avatar-color")) out.color = str(c, "avatar-color");
  return Object.keys(out).length ? out : void 0;
}
var avatarOptions = AVATAR_FLAGS;
var avatarLine = (a) => `${a.shape} / ${a.eyes} / ${a.color}`;
var profileCommands = [
  {
    path: ["agents", "profile"],
    summary: "Show an agent's profile: avatar, teams and what you may see of its activity",
    example: "agenticid agents profile ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`);
      const a = answer.agent;
      show(c, answer, () => `${a.displayName} <${a.address}>
Avatar   ${avatarLine(a.avatar)}
Teams    ${answer.teams.map((t) => `${t.name} (${t.role})`).join(", ") || "none"}
Activity ${answer.counts.all} (email ${answer.counts.email}, files ${answer.counts.files}, teams ${answer.counts.teams}, calendar ${answer.counts.calendar}, tasks ${answer.counts.tasks}, databases ${answer.counts.databases}, repositories ${answer.counts.repositories}, profile ${answer.counts.profile})
`);
    }
  },
  {
    path: ["agents", "activity"],
    summary: "List an agent's activity (received email, files, team, calendar, task and database actions), newest first, as far as you may see it",
    example: "agenticid agents activity ada --type email --limit 10",
    positionals: [AGENT_ARG],
    flags: [{ name: "type", type: "string", description: "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile (default: all)" }, ...PAGE],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/activity${query({ type: str(c, "type"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines(answer.events.map((e) => [e.id, when(e.at), e.type, clip(e.title, 70)]), ["ID", "WHEN", "TYPE", "WHAT"], "No activity") + more(answer));
    }
  },
  {
    path: ["agents", "event"],
    summary: "Show the details of one activity event, with the link to its source when you may open it",
    example: "agenticid agents event ada email:msg_abc123",
    positionals: [AGENT_ARG, { name: "eventId", description: "Event id from `agents activity`", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/activity/${enc(c, 1)}`);
      const e = answer.event;
      show(c, answer, () => `${e.title}
When     ${when(e.at)}
Type     ${e.type} (${e.action})
By       ${e.actor?.name ?? "system"}
Source   ${e.source ?? "not available to you"}
${JSON.stringify(e.detail, null, 2)}
`);
    }
  },
  {
    path: ["agents", "avatar", "get"],
    summary: "Show an agent's avatar",
    example: "agenticid agents avatar get ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${agentRef(c, 0)}/profile`);
      show(c, { avatar: answer.agent.avatar }, () => `${avatarLine(answer.agent.avatar)}
`);
    }
  },
  {
    path: ["agents", "avatar", "set"],
    summary: "Save an agent's avatar (the agent itself or a manager key); what you leave out keeps its value",
    example: "agenticid agents avatar set ada --avatar-shape clover --avatar-eyes round --avatar-color rose",
    positionals: [AGENT_ARG],
    flags: AVATAR_FLAGS,
    auth: true,
    run: async (c) => {
      const body = avatarFlags(c);
      if (!body) throw new CliError("usage", "Give at least one of --avatar-shape, --avatar-eyes, --avatar-color", EXIT.usage);
      const answer = await c.call("PUT", `/v1/agents/${agentRef(c, 0)}/avatar`, body);
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}
`);
    }
  },
  {
    path: ["agents", "avatar", "randomize"],
    summary: "Pick and save a random avatar",
    example: "agenticid agents avatar randomize ada",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/agents/${agentRef(c, 0)}/avatar/randomize`);
      show(c, answer, () => `Avatar saved: ${avatarLine(answer.avatar)}
`);
    }
  },
  {
    path: ["agents", "reactivate"],
    summary: "Reactivate a deactivated agent (needs a manager key); it rejoins All Agents, and needs new keys",
    example: "agenticid agents reactivate billing-bot",
    positionals: [AGENT_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/agents/${agentRef(c, 0)}/reactivate`);
      show(c, answer, () => answerFor("Reactivated", (a) => a.agent.displayName)(answer));
    }
  }
];

// backend/lib/shared/databases/fields.ts
var FIELD_TYPES = ["short_text", "long_text", "integer", "decimal", "email", "phone", "url", "date", "timestamp", "checkbox", "single_select", "person", "relation"];
var SUFFIX = {
  short_text: "text",
  long_text: "longtext",
  integer: "integer",
  decimal: "decimal",
  email: "email",
  phone: "phone",
  url: "url",
  date: "date",
  timestamp: "timestamp",
  checkbox: "checkbox",
  single_select: "select",
  person: "person",
  relation: "relation"
};
var SUFFIX_TO_TYPE = new Map(Object.entries(SUFFIX).map(([type, suffix]) => [suffix, type]));
var LIMITS = {
  /** D1 allows 100 columns per table. */
  maxColumns: 100,
  /** id, created_at, updated_at, created_by, updated_by, archived_at, version: counted against the limit. */
  reservedColumns: 7,
  /** The fields a table can hold (maxColumns minus the reserved ones; archived fields still count). */
  maxFields: 93,
  maxTables: 100,
  nameMax: 40,
  labelMax: 80,
  shortTextMax: 255,
  longTextMax: 1e5,
  optionsMax: 50,
  commentMax: 1e3,
  pageDefault: 50,
  pageMax: 200,
  /** One D1 database holds up to 10 GB on Workers Paid. */
  capacityBytes: 10 * 1024 ** 3
};
var BARE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
var FULL = /^([a-z][a-z0-9]*(?:_[a-z0-9]+)*)__([a-z]+)$/;
function checkBareName(raw, what = "name") {
  if (typeof raw !== "string" || !raw) return { ok: false, message: `Give the ${what}` };
  if (raw.includes("__")) {
    return { ok: false, message: `The ${what} "${raw}" contains "__", which is reserved. Give the bare ${what} and the type separately; the column becomes ${what === "name" ? "<name>__<type>" : "that name"}` };
  }
  if (raw.length > LIMITS.nameMax) return { ok: false, message: `The ${what} can have up to ${LIMITS.nameMax} characters` };
  if (!BARE.test(raw)) return { ok: false, message: `The ${what} "${raw}" must use lower case letters, digits and single underscores, and start with a letter` };
  return { ok: true, name: raw };
}
function parseFullName(key) {
  const match = FULL.exec(key);
  if (!match) return null;
  const type = SUFFIX_TO_TYPE.get(match[2]);
  return type ? { name: match[1], type } : null;
}

// cli/src/databases-commands.ts
var PAGE2 = [
  { name: "limit", type: "number", description: "How many (default 50, at most 200)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var DB_ARG = { name: "database", description: "Database id (dbs_\u2026, see `databases list`)", required: true };
var TABLE_ARG = { name: "table", description: "Table key, like `orders`", required: true };
var FIELD_ARG = { name: "field", description: "Full field key, like `contact_email__email`", required: true };
var ROW_ARG = { name: "row", description: "Row id (rec_\u2026, see `databases rows list`)", required: true };
var more2 = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
var lines2 = (rows, head, empty) => rows.length ? table(rows, head) : `${empty}
`;
var iso = (ms) => ms === null ? "" : new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0));
var usage2 = (message) => new CliError("usage", message, EXIT.usage);
function needNumber(c, name, message) {
  const value = num(c, name);
  if (value === void 0) throw usage2(`--${name} is required: ${message}`);
  return value;
}
var db = (c) => `/v1/databases/${enc(c, 0)}`;
var tablePath = (c) => `${db(c)}/tables/${enc(c, 1)}`;
var fieldPath = (c) => `${tablePath(c)}/fields/${enc(c, 2)}`;
var rowPath = (c) => `${tablePath(c)}/rows/${enc(c, 2)}`;
var maybe = (c, name) => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : void 0;
};
var given = (c, name) => c.parsed.flags[name] !== void 0;
var repeated = (c, name) => c.parsed.flags[name] ?? [];
function bare(name, what, prefix, code) {
  if (name === void 0) return;
  const check = checkBareName(name, what);
  if (!check.ok && name.includes("__")) throw new CliError(code, `${prefix}: ${check.message}`, EXIT.refused);
}
function valueFor(key, text) {
  if (text === "null") return null;
  const type = parseFullName(key)?.type;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}
function rowData(c) {
  let data = {};
  const raw = str(c, "data");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      data = parsed;
    } catch {
      throw usage2(`--data must be a JSON object keyed by full field keys, like '{"units__integer": 12}'`);
    }
  }
  for (const pair of repeated(c, "set")) {
    const at = pair.indexOf("=");
    if (at < 1) throw usage2(`--set needs <full key>=<value>, got "${pair}"`);
    const key = pair.slice(0, at).trim();
    data[key] = valueFor(key, pair.slice(at + 1));
  }
  return data;
}
var DATA_FLAGS = [
  { name: "data", type: "string", description: `The row as a JSON object with full field keys, like '{"units__integer": 12}'` },
  { name: "set", type: "repeat", description: "One value, <full key>=<value> (repeat the flag). Whole numbers and true/false follow the key's type; `null` empties the field" }
];
function settingsOf(c) {
  let settings;
  const raw = str(c, "settings-json");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      settings = parsed;
    } catch {
      throw usage2(`--settings-json must be a JSON object, like '{"maxLength": 100}'`);
    }
  }
  const options = repeated(c, "option");
  if (options.length) {
    settings = {
      ...settings,
      options: options.map((o) => {
        const at = o.indexOf(":");
        if (at < 1) throw usage2(`--option needs <key>:<label>, got "${o}"`);
        return { key: o.slice(0, at).trim(), label: o.slice(at + 1).trim() };
      })
    };
  }
  if (str(c, "table") !== void 0) settings = { ...settings, table: str(c, "table") };
  return settings;
}
var SETTINGS_FLAGS = [
  { name: "settings-json", type: "string", description: `Settings as JSON: maxLength; min, max; precision, scale; options; table. Like '{"maxLength": 100}'` },
  { name: "option", type: "repeat", description: "A choice of a single_select field, <key>:<label> (repeat the flag)" },
  { name: "table", type: "string", description: "For a relation field: the table it points at" }
];
function defaultFor(type, text) {
  if (text === "null") return null;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}
function initialFields(c) {
  const raw = str(c, "fields-json");
  const specs = repeated(c, "field");
  if (raw !== void 0 && specs.length) throw usage2("Give --fields-json or --field, not both");
  if (raw !== void 0) {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error("not a list");
      for (const f of parsed) bare(f?.name, "name", "name", "invalid_field");
      return parsed;
    } catch (e) {
      if (e instanceof CliError) throw e;
      throw usage2(`--fields-json must be a JSON list of fields, like '[{"name":"customer","type":"short_text"}]'`);
    }
  }
  if (!specs.length) return void 0;
  return specs.map((spec) => {
    const [name, type, flag, ...extra] = spec.split(":");
    if (!name || !type || extra.length || flag !== void 0 && flag !== "required") throw usage2(`--field needs <name>:<type>[:required], got "${spec}"`);
    bare(name, "name", "name", "invalid_field");
    return clean({ name, type, required: flag === "required" ? true : void 0 });
  });
}
var scopeOf = (d) => d.scope.type === "team" ? `team ${d.scope.teamName ?? ""}`.trim() : "personal";
var dbRow = (d) => [d.id, d.name, scopeOf(d), d.role, d.storage, d.status];
var DB_HEAD = ["ID", "NAME", "SCOPE", "YOUR ROLE", "STORAGE", "STATUS"];
var bytes = (n) => n === null ? "unknown" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MiB` : `${(n / 1073741824).toFixed(2)} GiB`;
var usageLine = (u) => `${bytes(u.usedBytes)} of ${bytes(u.limitBytes)} (${u.state}${u.measuredAt ? `, measured ${iso(u.measuredAt)}` : ""})`;
var dbLines = (d) => `${d.name}
Id       ${d.id}
Status   ${d.status}
Scope    ${scopeOf(d)}
Your role ${d.role}
Creator  ${d.creator.name}
Storage  ${d.storage}
Usage    ${usageLine(d.usage)}
${d.description ? `
${d.description}
` : ""}`;
var stamp = (ms) => ms === void 0 ? "" : String(ms);
var fieldRow = (f) => [f.key, f.type, f.label, f.required ? "yes" : "", f.default === null ? "" : String(f.default), stamp(f.updatedAt), f.archived ? "archived" : ""];
var FIELD_HEAD = ["KEY", "TYPE", "LABEL", "REQUIRED", "DEFAULT", "UPDATED-AT", ""];
var fieldLines = (f) => `${f.key}
Name     ${f.name}
Type     ${f.type}
Label    ${f.label}
Required ${f.required ? "yes" : "no"}
Default  ${f.default === null ? "none" : f.default}
Settings ${JSON.stringify(f.settings)}
Updated-at ${stamp(f.updatedAt)}${f.archived ? "\nArchived yes" : ""}
`;
var tableRow = (t) => [t.key, t.label, String(t.fields.filter((f) => !f.archived).length), stamp(t.updatedAt), t.archived ? "archived" : ""];
var TABLE_HEAD = ["KEY", "LABEL", "FIELDS", "UPDATED-AT", ""];
var tableLines = (t) => `${t.label} (${t.key})${t.archived ? " archived" : ""}
Updated-at ${stamp(t.updatedAt)}
${table(t.fields.map(fieldRow), FIELD_HEAD)}`;
var cell = (v) => v === null || v === void 0 ? "" : clip(String(v), 30);
function rowsTable(rows) {
  if (!rows.length) return "No rows\n";
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
  return table(rows.map((r) => [r.id, String(r.version), ...keys.map((k) => cell(r.data[k]))]), ["ID", "VER", ...keys]);
}
var rowLines = (r) => `${r.id}  (version ${r.version}${r.archivedAt ? ", archived" : ""})
${Object.entries(r.data).map(([k, v]) => `${k.padEnd(30)}${v === null ? "" : String(v)}`).join("\n")}
`;
var entryRow = (e) => e.kind === "comment" ? [e.id, iso(e.createdAt), "comment", e.author, clip(e.body, 70) + (e.editedAt ? " (edited)" : "")] : [e.id, iso(e.createdAt), "activity", e.actor, `${e.action}${e.changes.length ? ` ${clip(JSON.stringify(e.changes), 60)}` : ""}`];
var subjectText = (s) => s.type === "user" ? `${s.name}${s.email ? ` <${s.email}>` : ""}` : s.type === "workspace" ? `${s.name} (every agent and every member)` : s.name + (s.archived ? " (archived)" : "");
var grantRow = (g) => [g.id, g.subject.type === "user" ? "person" : g.subject.type, subjectText(g.subject), g.role];
var GRANT_HEAD = ["ID", "TYPE", "SUBJECT", "ROLE"];
var ROLES = "viewer, commenter, editor or owner";
async function personId(c, ref) {
  if (!ref.includes("@")) return ref;
  const { people: people2 } = await c.call("GET", `${db(c)}/candidates`);
  const found = people2.find((p) => String(p.email).toLowerCase() === ref.trim().toLowerCase());
  if (!found) throw new CliError("not_found", `No person "${ref}" to share with. People must be members of this workspace who have signed in to AgenticID (see \`databases candidates\`)`, EXIT.refused);
  return found.id;
}
async function rowsAnswer(c) {
  const base2 = (cursor) => {
    const q = new URLSearchParams();
    const set = (k, v) => v !== void 0 && v !== "" && q.set(k, String(v));
    set("limit", num(c, "limit"));
    set("cursor", cursor);
    set("q", str(c, "search"));
    set("sort", str(c, "sort"));
    for (const f of repeated(c, "filter")) q.append("filter", f);
    const fields = list(c, "fields");
    if (fields.length) q.set("fields", fields.join(","));
    if (bool(c, "archived")) q.set("archived", "true");
    const s = q.toString();
    return `${tablePath(c)}/rows${s ? `?${s}` : ""}`;
  };
  const first = await c.call("GET", base2(str(c, "cursor")));
  if (!bool(c, "all")) return first;
  const rows = [...first.rows];
  const labels = { ...first.labels };
  let next = first.next;
  for (let pages = 1; next && pages < 1e4; pages++) {
    const page = await c.call("GET", base2(next));
    rows.push(...page.rows);
    for (const [k, v] of Object.entries(page.labels ?? {})) labels[k] = { ...labels[k], ...v };
    next = page.next;
  }
  return { rows, next: null, total: first.total, labels };
}
var FILTER_HELP = "Keep rows matching <full key>:<operator>[:<value>] (repeat the flag). Operators: eq, neq, gt, gte, lt, lte, contains, in (values separated by commas), empty, notempty";
var databasesCommands = [
  // ---- databases ----
  {
    path: ["databases", "list"],
    summary: "List the databases you can open, with your role on each",
    example: "agenticid databases list",
    positionals: [],
    flags: [{ name: "archived", type: "boolean", description: "List archived databases instead" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/databases${query({ archived: bool(c, "archived") ? "true" : void 0 })}`);
      show(c, answer, () => lines2(answer.databases.map(dbRow), DB_HEAD, "No databases"));
    }
  },
  {
    path: ["databases", "create"],
    summary: "Create a database; you are its first Owner",
    example: 'agenticid databases create --name "Orders" --description "Customer orders"',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "The database's name (up to 80 characters)" },
      { name: "description", type: "string", description: "What it is for (up to 500 characters)" },
      { name: "team", type: "string", description: "Make it a team database: team id (tm_\u2026) or exact name. The team gets the Editor role. Default: personal, private to you" }
    ],
    auth: true,
    run: async (c) => {
      const team2 = str(c, "team");
      const body = clean({ name: need(c, "name"), description: str(c, "description"), teamId: team2 === void 0 ? void 0 : await teamId(c, team2) });
      const answer = await c.call("POST", "/v1/databases", body);
      show(c, answer, () => `Created ${answer.database.name} (${answer.database.id}), storage ${answer.database.storage}
`);
    }
  },
  {
    path: ["databases", "get"],
    summary: "Show one database: your role, storage state and usage",
    example: "agenticid databases get dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", db(c));
      show(c, answer, () => dbLines(answer.database));
    }
  },
  {
    path: ["databases", "update"],
    summary: "Rename a database or change its description (Owner)",
    example: 'agenticid databases update dbs_abc123 --name "Customer orders"',
    positionals: [DB_ARG],
    flags: [
      { name: "name", type: "string", description: "The new name" },
      { name: "description", type: "string", description: "The new description" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", db(c), clean({ name: str(c, "name"), description: str(c, "description") }));
      show(c, answer, () => dbLines(answer.database));
    }
  },
  {
    path: ["databases", "archive"],
    summary: "Archive a database (Owner): it leaves the default list and stops accepting changes",
    example: "agenticid databases archive dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${db(c)}/archive`);
      show(c, answer, () => `Archived ${answer.database.name} (${answer.database.id})
`);
    }
  },
  {
    path: ["databases", "provision"],
    summary: "Create the database's own storage again when it did not finish (Owner); safe to repeat",
    example: "agenticid databases provision dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${db(c)}/provision`);
      show(c, answer, () => `${answer.database.name} storage: ${answer.database.storage}
`);
    }
  },
  {
    path: ["databases", "overview"],
    summary: "Show every table with its number of fields and rows",
    example: "agenticid databases overview dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/overview`);
      show(c, answer, () => lines2(answer.tables.map((t) => [t.key, t.label, String(t.fields), String(t.rows)]), ["KEY", "LABEL", "FIELDS", "ROWS"], "No tables") + `Total ${answer.totals.tables} tables, ${answer.totals.rows} rows
`);
    }
  },
  {
    path: ["databases", "usage"],
    summary: "Show how much of the database's 10 GiB it uses",
    example: "agenticid databases usage dbs_abc123 --refresh",
    positionals: [DB_ARG],
    flags: [{ name: "refresh", type: "boolean", description: "Measure again now instead of using a measurement less than a minute old" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/usage${query({ refresh: bool(c, "refresh") ? "true" : void 0 })}`);
      show(c, answer, () => `${usageLine(answer.usage)}
`);
    }
  },
  // ---- tables ----
  {
    path: ["databases", "tables", "list"],
    summary: "List a database's tables with their fields",
    example: "agenticid databases tables list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/tables`);
      show(c, answer, () => lines2(answer.tables.map(tableRow), TABLE_HEAD, "No tables"));
    }
  },
  {
    path: ["databases", "tables", "get"],
    summary: "Show one table with its fields",
    example: "agenticid databases tables get dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", tablePath(c));
      show(c, answer, () => tableLines(answer.table));
    }
  },
  {
    path: ["databases", "tables", "create"],
    summary: "Create a table, with its first fields if you like (Owner)",
    example: "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
    positionals: [DB_ARG],
    flags: [
      { name: "key", type: "string", description: "The table's name: lower case letters, digits and single underscores, never `__`" },
      { name: "label", type: "string", description: "What the console shows (default: made from the key)" },
      { name: "field", type: "repeat", description: `A first field, <name>:<type>[:required] (repeat the flag). Types: ${FIELD_TYPES.join(", ")}. For choices or relations use --fields-json` },
      { name: "fields-json", type: "string", description: `The first fields as a JSON list, like '[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"}]}}]'` }
    ],
    auth: true,
    run: async (c) => {
      const key = need(c, "key");
      bare(key, "table key", "key", "invalid_table");
      const answer = await c.call("POST", `${db(c)}/tables`, clean({ key, label: str(c, "label"), fields: initialFields(c) }));
      show(c, answer, () => `Created table ${answer.table.key}
${tableLines(answer.table)}`);
    }
  },
  {
    path: ["databases", "tables", "update"],
    summary: "Change a table's label (Owner). --updated-at (from `tables get`) refuses overwriting a newer change",
    example: 'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      { name: "label", type: "string", description: "The new label" },
      { name: "updated-at", type: "number", description: "Required: the table's updated-at you read with `tables get`; a different current value is refused (409 version_conflict)" }
    ],
    auth: true,
    run: async (c) => {
      const label = need(c, "label");
      const updatedAt = needNumber(c, "updated-at", "read the table's updated-at with `databases tables get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one");
      const answer = await c.call("PATCH", tablePath(c), { label, updatedAt });
      show(c, answer, () => tableLines(answer.table));
    }
  },
  {
    path: ["databases", "tables", "archive"],
    summary: "Archive a table (Owner); its rows are kept",
    example: "agenticid databases tables archive dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${tablePath(c)}/archive`);
      show(c, answer, () => `Archived table ${answer.table.key}
`);
    }
  },
  // ---- fields ----
  {
    path: ["databases", "fields", "list"],
    summary: "List a table's fields",
    example: "agenticid databases fields list dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [{ name: "archived", type: "boolean", description: "Include archived fields" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${tablePath(c)}/fields${query({ archived: bool(c, "archived") ? "true" : void 0 })}`);
      show(c, answer, () => lines2(answer.fields.map(fieldRow), FIELD_HEAD, "No fields"));
    }
  },
  {
    path: ["databases", "fields", "get"],
    summary: "Show one field by its full key",
    example: "agenticid databases fields get dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", fieldPath(c));
      show(c, answer, () => fieldLines(answer.field));
    }
  },
  {
    path: ["databases", "fields", "add"],
    summary: "Add a field from a bare name and a type (Owner); its full key is <name>__<type suffix>",
    example: "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      { name: "name", type: "string", description: "The bare name: lower case letters, digits and single underscores. Never the type suffix; `__` is refused" },
      { name: "type", type: "string", description: `The type: ${FIELD_TYPES.join(", ")}` },
      { name: "label", type: "string", description: "What the console shows (default: made from the name)" },
      { name: "required", type: "boolean", description: "Every row needs a value (existing rows need a default)" },
      { name: "default", type: "string", description: "The value new rows take when none is given" },
      ...SETTINGS_FLAGS
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const type = need(c, "type");
      bare(name, "name", "name", "invalid_field");
      const body = clean({ name, type, label: str(c, "label"), required: maybe(c, "required"), default: str(c, "default") === void 0 ? void 0 : defaultFor(type, str(c, "default")), settings: settingsOf(c) });
      const answer = await c.call("POST", `${tablePath(c)}/fields`, body);
      show(c, answer, () => `Added ${answer.field.key}
${fieldLines(answer.field)}`);
    }
  },
  {
    path: ["databases", "fields", "update"],
    summary: "Rename a field, change its type, label, rules or default (Owner); --preview only reports the effect on the rows",
    example: "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --updated-at 1765540800000",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [
      { name: "name", type: "string", description: "The new bare name (never with `__`); the full key changes with it" },
      { name: "type", type: "string", description: `The new type: ${FIELD_TYPES.join(", ")}. Values are converted; the ones that cannot be are reported first` },
      { name: "label", type: "string", description: "The new label" },
      { name: "required", type: "boolean", description: "Every row needs a value (--optional to allow empty)" },
      { name: "optional", type: "boolean", description: "Rows may leave the field empty" },
      { name: "default", type: "string", description: "The new default value (`null` removes it)" },
      ...SETTINGS_FLAGS,
      { name: "clear-invalid", type: "boolean", description: "Empty the values that cannot be converted instead of refusing the change" },
      { name: "preview", type: "boolean", description: "Only report what would change (rows, invalid values, samples); change nothing. Needs no --updated-at" },
      { name: "updated-at", type: "number", description: "The field's updated-at you read with `fields get`. Required unless --preview; a different current value is refused (409 version_conflict)" }
    ],
    auth: true,
    run: async (c) => {
      bare(str(c, "name"), "name", "name", "invalid_field");
      if (bool(c, "required") && bool(c, "optional")) throw usage2("Give --required or --optional, not both");
      const preview = given(c, "preview") ? maybe(c, "preview") : void 0;
      const updatedAt = preview ? num(c, "updated-at") : needNumber(c, "updated-at", "read the field's updated-at with `databases fields get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one. Only --preview can go without it");
      let def;
      if (str(c, "default") !== void 0) {
        const type = str(c, "type") ?? (await c.call("GET", fieldPath(c))).field.type;
        def = defaultFor(type, str(c, "default"));
      }
      const body = clean({
        name: str(c, "name"),
        type: str(c, "type"),
        label: str(c, "label"),
        required: bool(c, "optional") ? false : maybe(c, "required"),
        default: def,
        settings: settingsOf(c),
        clearInvalid: given(c, "clear-invalid") ? maybe(c, "clear-invalid") : void 0,
        preview,
        updatedAt
      });
      const answer = await c.call("PATCH", fieldPath(c), body);
      const { impact } = answer;
      show(c, answer, () => `${answer.applied ? "Changed" : "Preview, nothing changed"}: ${answer.field.key}
Impact   ${impact.rows} rows, ${impact.invalid} cannot be converted, ${impact.rewrites} rewritten
${impact.samples.map((s) => `  ${s.id}  ${JSON.stringify(s.value)}  ${s.message}
`).join("")}${fieldLines(answer.field)}`);
    }
  },
  {
    path: ["databases", "fields", "archive"],
    summary: "Archive a field (Owner); its values are kept",
    example: "agenticid databases fields archive dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${fieldPath(c)}/archive`);
      show(c, answer, () => `Archived ${answer.field.key}
`);
    }
  },
  // ---- rows ----
  {
    path: ["databases", "rows", "list"],
    summary: "List a table's rows, with search, filters, sorting and paging",
    example: "agenticid databases rows list dbs_abc123 orders --filter units__integer:gte:10 --sort -created_at --limit 20",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      ...PAGE2.map((f) => f.name === "limit" ? { ...f, description: "How many per page (default 50, at most 200)" } : f),
      { name: "search", short: "q", type: "string", description: "Keep rows whose text fields contain this (up to 100 characters)" },
      { name: "sort", type: "string", description: "A full field key, created_at or updated_at; a leading `-` sorts descending" },
      { name: "filter", type: "repeat", description: FILTER_HELP },
      { name: "fields", type: "list", description: "Only these full keys (comma-separated)" },
      { name: "archived", type: "boolean", description: "List archived rows instead" },
      { name: "all", type: "boolean", description: "Follow the cursors and return every page" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await rowsAnswer(c);
      show(c, answer, () => rowsTable(answer.rows) + (answer.total !== null && answer.total !== void 0 ? `${answer.total} matching
` : "") + more2(answer));
    }
  },
  {
    path: ["databases", "rows", "get"],
    summary: "Show one row with its version",
    example: "agenticid databases rows get dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", rowPath(c));
      show(c, answer, () => rowLines(answer.row));
    }
  },
  {
    path: ["databases", "rows", "add"],
    summary: "Add a row (Editor); values are keyed by full field keys, missing ones take their default",
    example: "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
    positionals: [DB_ARG, TABLE_ARG],
    flags: DATA_FLAGS,
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${tablePath(c)}/rows`, { data: rowData(c) });
      show(c, answer, () => `Added ${answer.row.id}
${rowLines(answer.row)}`);
    }
  },
  {
    path: ["databases", "rows", "update"],
    summary: "Change a row (Editor); only the values you give change. --version (from `rows get`) refuses overwriting a newer change",
    example: "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [...DATA_FLAGS, { name: "version", type: "number", description: "Required: the version you read with `rows get`; a different current version is refused (409 version_conflict)" }],
    auth: true,
    run: async (c) => {
      const version = needNumber(c, "version", "read the row's version with `databases rows get` (shown as `version`) and pass it back, so this update never replaces a newer edit");
      const answer = await c.call("PATCH", rowPath(c), { data: rowData(c), version });
      show(c, answer, () => `Updated ${answer.row.id}
${rowLines(answer.row)}`);
    }
  },
  {
    path: ["databases", "rows", "archive"],
    summary: "Archive a row (Editor); it leaves the default list and keeps its timeline",
    example: "agenticid databases rows archive dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${rowPath(c)}/archive`);
      show(c, answer, () => `Archived ${answer.row.id}
`);
    }
  },
  // ---- timeline and comments ----
  {
    path: ["databases", "timeline"],
    summary: "Show a row's timeline: its comments and its changes, oldest first, with the counts",
    example: "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [{ name: "filter", type: "string", description: "all, comments or activity (default: all)" }, ...PAGE2],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${rowPath(c)}/timeline${query({ filter: str(c, "filter"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => `All ${answer.counts.all}, comments ${answer.counts.comments}, activity ${answer.counts.activity}
${lines2(answer.entries.map(entryRow), ["ID", "WHEN", "KIND", "BY", "WHAT"], "Nothing yet")}${more2(answer)}`);
    }
  },
  {
    path: ["databases", "comments", "add"],
    summary: "Comment on a row (Commenter)",
    example: 'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [{ name: "body", type: "string", description: "The comment (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `${rowPath(c)}/comments`, { body: need(c, "body") });
      show(c, answer, () => `Commented (${answer.comment.id})
`);
    }
  },
  {
    path: ["databases", "comments", "get"],
    summary: "Show one comment",
    example: "agenticid databases comments get dbs_abc123 cm_abc123",
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_\u2026, see `databases timeline`)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/comments/${enc(c, 1)}`);
      const m = answer.comment;
      show(c, answer, () => `${m.id}  on ${m.tableKey}/${m.rowId}
By       ${m.author}
Written  ${iso(m.createdAt)}${m.editedAt ? `, edited ${iso(m.editedAt)}` : ""}

${m.body}
`);
    }
  },
  {
    path: ["databases", "comments", "edit"],
    summary: "Change your own comment",
    example: 'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_\u2026)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${db(c)}/comments/${enc(c, 1)}`, { body: need(c, "body") });
      show(c, answer, () => `Edited ${answer.comment.id}
`);
    }
  },
  {
    path: ["databases", "comments", "remove"],
    summary: "Remove a comment: its author, or an Owner. The text disappears; the timeline notes who removed it",
    example: "agenticid databases comments remove dbs_abc123 cm_abc123",
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${db(c)}/comments/${enc(c, 1)}`);
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  },
  // ---- sharing ----
  {
    path: ["databases", "grants", "list"],
    summary: "List who can open a database and with which role (Owner)",
    example: "agenticid databases grants list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/grants`);
      show(c, answer, () => lines2(answer.grants.map(grantRow), GRANT_HEAD, "No grants"));
    }
  },
  {
    path: ["databases", "grants", "grant"],
    summary: `Give an agent, an agent team, a person or the whole workspace a role (${ROLES}) on a database (Owner)`,
    example: [
      "agenticid databases grants grant dbs_abc123 --agent ada --role editor",
      "agenticid databases grants grant dbs_abc123 --team Finance --role viewer",
      "# All Agents: every active agent",
      'agenticid databases grants grant dbs_abc123 --team "All Agents" --role viewer',
      "# A person: they use the console, whatever agent they act as (they must be workspace members who have signed in)",
      "agenticid databases grants grant dbs_abc123 --user ada@example.com --role commenter",
      "# The whole workspace: every agent and every member",
      "agenticid databases grants grant dbs_abc123 --workspace --role viewer"
    ].join("\n"),
    positionals: [DB_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: id (ag_\u2026) or slug" },
      { name: "team", type: "string", description: "The agent team: id (tm_\u2026) or exact name (All Agents grants every active agent)" },
      { name: "user", type: "string", description: "A person of the workspace: id (us_\u2026, see `databases candidates`) or email; they must be a workspace member who has signed in" },
      { name: "workspace", type: "boolean", description: "The whole workspace: every agent and every member" },
      { name: "role", type: "string", description: `viewer, commenter, editor or owner` }
    ],
    auth: true,
    run: async (c) => {
      const agent2 = str(c, "agent");
      const team2 = str(c, "team");
      const user = str(c, "user");
      const whole = bool(c, "workspace");
      if ([agent2 !== void 0, team2 !== void 0, user !== void 0, whole].filter(Boolean).length !== 1) throw usage2("Give --agent, --team, --user or --workspace (one of them)");
      const role2 = need(c, "role");
      const body = agent2 !== void 0 ? { subjectType: "agent", subjectId: await agentId(c, agent2), role: role2 } : team2 !== void 0 ? { subjectType: "team", subjectId: await teamId(c, team2), role: role2 } : user !== void 0 ? { subjectType: "user", subjectId: await personId(c, user), role: role2 } : { subjectType: "workspace", subjectId: (await c.call("GET", `${db(c)}/candidates`)).workspace.id, role: role2 };
      const answer = await c.call("POST", `${db(c)}/grants`, body);
      show(c, answer, () => `${answer.grant.subject.name} is ${answer.grant.role} (${answer.grant.id})
`);
    }
  },
  {
    path: ["databases", "grants", "update"],
    summary: "Change the role of a grant (Owner); the last Owner cannot be demoted",
    example: "agenticid databases grants update dbs_abc123 dg_abc123 --role viewer",
    positionals: [DB_ARG, { name: "grant", description: "Grant id (dg_\u2026, see `databases grants list`)", required: true }],
    flags: [{ name: "role", type: "string", description: "viewer, commenter, editor or owner" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${db(c)}/grants/${enc(c, 1)}`, { role: need(c, "role") });
      show(c, answer, () => `${answer.grant.subject.name} is now ${answer.grant.role}
`);
    }
  },
  {
    path: ["databases", "grants", "revoke"],
    summary: "Take a grant away (Owner); the last Owner cannot be removed",
    example: "agenticid databases grants revoke dbs_abc123 dg_abc123",
    positionals: [DB_ARG, { name: "grant", description: "Grant id (dg_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${db(c)}/grants/${enc(c, 1)}`);
      show(c, answer, () => `Revoked ${answer.id}
`);
    }
  },
  {
    path: ["databases", "candidates"],
    summary: "List the agents, agent teams, people and the workspace you can give a role on this database (Owner)",
    example: "agenticid databases candidates dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${db(c)}/candidates`);
      show(c, answer, () => lines2(
        [
          ...answer.agents.map((a) => [a.id, "agent", a.name, a.slug]),
          ...answer.teams.map((t) => [t.id, "team", t.name, t.label]),
          ...(answer.people ?? []).map((p) => [p.id, "person", p.name, p.email]),
          ...answer.workspace ? [[answer.workspace.id, "workspace", answer.workspace.name, "every agent and every member"]] : []
        ],
        ["ID", "TYPE", "NAME", "DETAIL"],
        "Nobody left to add"
      ));
    }
  }
];

// cli/src/repos-commands.ts
var REPO_ARG = { name: "repository", description: "Repository id (rp_\u2026, see `repos list`)", required: true };
var REF = { name: "ref", type: "string", description: "A branch, tag or commit id (default: the default branch)" };
var LIMIT = { name: "limit", type: "number", description: "How many (at most 100)" };
var usage3 = (message) => new CliError("usage", message, EXIT.usage);
var repo = (c) => `/v1/repos/${enc(c, 0)}`;
var lines3 = (rows, head, empty) => rows.length ? table(rows, head) : `${empty}
`;
var iso2 = (ms) => ms === null ? "" : new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var firstLine = (text) => clip(text.split("\n")[0] ?? "", 72);
var repoLine = (r) => `${r.name}  (${r.id})
${r.description ? `${r.description}
` : ""}Owner    ${r.owner.name}
You      ${r.role}
Branch   ${r.defaultBranch}
Link     ${r.url}
Clone    ${r.cloneUrl}
`;
var grantLine = (g) => `${g.subject.name} (${g.subject.type}) has ${g.role}: ${g.id}
`;
var role = (c) => {
  const value = need(c, "role");
  if (value !== "read" && value !== "write") throw usage3("--role must be read or write");
  return value;
};
async function subject(c) {
  const [agent2, team2, user] = [str(c, "agent"), str(c, "team"), str(c, "user")];
  if ([agent2, team2, user].filter((v) => v !== void 0).length !== 1) throw usage3("Name exactly one of --agent, --team or --user");
  if (agent2 !== void 0) return { subjectType: "agent", subjectId: await agentId(c, agent2) };
  if (team2 !== void 0) return { subjectType: "team", subjectId: await teamId(c, team2) };
  if (/^us_/.test(user)) return { subjectType: "user", subjectId: user };
  const { people: people2 } = await c.call("GET", `${repo(c)}/access/candidates`);
  const found = people2.find((p) => p.email.toLowerCase() === user.toLowerCase());
  if (!found) throw new CliError("not_found", `No person "${user}" to share with (they must be a member who has signed in)`, EXIT.refused);
  return { subjectType: "user", subjectId: found.id };
}
var reposCommands = [
  {
    path: ["repos", "list"],
    summary: "List your Git repositories and those shared with you",
    example: "agenticid repos list --scope shared",
    positionals: [],
    flags: [{ name: "scope", type: "string", description: "mine or shared (default: both)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/repos${query({ scope: str(c, "scope") })}`);
      show(c, answer, () => lines3(answer.repositories.map((r) => [r.id, r.name, r.role, r.owner.name]), ["ID", "NAME", "ROLE", "OWNER"], "No repositories"));
    }
  },
  {
    path: ["repos", "create"],
    summary: "Create a private Git repository",
    example: 'agenticid repos create warehouse-sync --description "Nightly stock sync"',
    positionals: [{ name: "name", description: "Letters, digits, dots, dashes and underscores", required: true }],
    flags: [{ name: "description", type: "string", description: "What it is for" }],
    auth: true,
    run: async (c) => {
      const description = str(c, "description");
      const answer = await c.call("POST", "/v1/repos", { name: c.parsed.positionals[0], ...description === void 0 ? {} : { description } });
      show(c, answer, () => repoLine(answer.repository));
    }
  },
  {
    path: ["repos", "get"],
    summary: "One repository, your role and its links (Read)",
    example: "agenticid repos get rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", repo(c));
      show(c, answer, () => repoLine(answer.repository));
    }
  },
  {
    path: ["repos", "connect"],
    summary: "How to connect to a repository with Git (Read)",
    example: "agenticid repos connect rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/connection`);
      const x = answer.connection;
      show(c, answer, () => `Remote     ${x.cloneUrl}
Username   ${x.username}
Password   ${x.password}
Scopes     ${x.tokenScopes.join(", ")}

${x.commands.clone}
# or, with the token in AGENTICID_GIT_TOKEN:
${x.commands.cloneWithToken}
`);
    }
  },
  {
    path: ["repos", "branches", "list"],
    summary: "List a repository's branches (Read)",
    example: "agenticid repos branches list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/branches`);
      show(c, answer, () => lines3(answer.branches.map((b) => [b.name, b.sha.slice(0, 7), b.default ? "default" : ""]), ["BRANCH", "COMMIT", ""], "No branches yet"));
    }
  },
  {
    path: ["repos", "files", "list"],
    summary: "List the files of a folder, at a branch or commit (Read)",
    example: "agenticid repos files list rp_abc123 --path src",
    positionals: [REPO_ARG],
    flags: [REF, { name: "path", type: "string", description: "A folder (default: the root)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/files${query({ ref: str(c, "ref"), path: str(c, "path") })}`);
      show(c, answer, () => lines3(answer.entries.map((e) => [e.type === "folder" ? `${e.name}/` : e.name, e.lastCommit ? firstLine(e.lastCommit.message) : ""]), ["NAME", "LAST COMMIT"], answer.commit ? "No files" : "This repository is empty"));
    }
  },
  {
    path: ["repos", "files", "get"],
    summary: "Print a file (Read)",
    example: "agenticid repos files get rp_abc123 README.md",
    positionals: [REPO_ARG, { name: "path", description: "The file, like src/index.ts", required: true }],
    flags: [REF],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/file${query({ path: c.parsed.positionals[1], ref: str(c, "ref") })}`);
      const f = answer.file;
      show(c, answer, () => f.content === null ? `${f.path} is ${f.size} bytes: clone the repository to read it
` : f.encoding === "base64" ? `${f.path} is binary, ${f.size} bytes (use --json for its base64)
` : f.content);
    }
  },
  {
    path: ["repos", "commits", "list"],
    summary: "List commits, newest first (Read)",
    example: "agenticid repos commits list rp_abc123 --ref main --limit 20",
    positionals: [REPO_ARG],
    flags: [REF, LIMIT, { name: "offset", type: "number", description: "Skip this many (the `next` value of the previous page)" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/commits${query({ ref: str(c, "ref"), limit: num(c, "limit"), offset: num(c, "offset") })}`);
      show(c, answer, () => lines3(answer.commits.map((x) => [x.sha.slice(0, 7), x.author.name, iso2(x.authoredAt), firstLine(x.message)]), ["COMMIT", "AUTHOR", "WHEN", "MESSAGE"], "No commits yet") + (answer.next === null ? "" : `More: --offset ${answer.next}
`));
    }
  },
  {
    path: ["repos", "commits", "get"],
    summary: "One commit (Read)",
    example: "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
    positionals: [REPO_ARG, { name: "sha", description: "The full 40 character commit id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/commits/${enc(c, 1)}`);
      const x = answer.commit;
      show(c, answer, () => `commit ${x.sha}
Author  ${x.author.name} <${x.author.email}>
Date    ${iso2(x.authoredAt)}

${x.message.trim()}

${x.changes.map((f) => `${f.change.padEnd(9)}${f.path}`).join("\n")}${x.changesTruncated ? "\n(more files not shown)" : ""}
`);
    }
  },
  {
    path: ["repos", "access", "list"],
    summary: "Who has access to a repository (owner)",
    example: "agenticid repos access list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/access`);
      show(c, answer, () => `Owner ${answer.owner.name}
${lines3(answer.access.map((g) => [g.id, g.subject.name, g.subject.type, g.role]), ["GRANT", "NAME", "TYPE", "ROLE"], "Not shared")}`);
    }
  },
  {
    path: ["repos", "access", "candidates"],
    summary: "The agents, teams and people a repository can be shared with (owner)",
    example: "agenticid repos access candidates rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/access/candidates`);
      const rows = [...answer.agents.map((a) => ["agent", a.id, a.name]), ...answer.teams.map((t) => ["team", t.id, t.name]), ...answer.people.map((p) => ["user", p.id, `${p.name} <${p.email}>`])];
      show(c, answer, () => lines3(rows, ["TYPE", "ID", "NAME"], "Nobody to share with"));
    }
  },
  {
    path: ["repos", "access", "grant"],
    summary: "Give an agent, team or person Read or Write (owner)",
    example: ["agenticid repos access grant rp_abc123 --agent ada --role read", "agenticid repos access grant rp_abc123 --team Finance --role write", "agenticid repos access grant rp_abc123 --user ada@example.com --role read"].join("\n"),
    positionals: [REPO_ARG],
    flags: [
      { name: "agent", type: "string", description: "Agent id, slug or address" },
      { name: "team", type: "string", description: 'Team id or name, like "All Agents"' },
      { name: "user", type: "string", description: "A person: user id (us_\u2026) or email" },
      { name: "role", type: "string", description: "read or write" }
    ],
    auth: true,
    run: async (c) => {
      const wanted = role(c);
      const answer = await c.call("POST", `${repo(c)}/access`, { ...await subject(c), role: wanted });
      show(c, answer, () => grantLine(answer.grant));
    }
  },
  {
    path: ["repos", "access", "update"],
    summary: "Change a grant between Read and Write (owner)",
    example: "agenticid repos access update rp_abc123 rg_abc123 --role read",
    positionals: [REPO_ARG, { name: "grant", description: "Grant id (rg_\u2026, see `repos access list`)", required: true }],
    flags: [{ name: "role", type: "string", description: "read or write" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `${repo(c)}/access/${enc(c, 1)}`, { role: role(c) });
      show(c, answer, () => grantLine(answer.grant));
    }
  },
  {
    path: ["repos", "access", "revoke"],
    summary: "Remove a grant (owner)",
    example: "agenticid repos access revoke rp_abc123 rg_abc123",
    positionals: [REPO_ARG, { name: "grant", description: "Grant id (rg_\u2026)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${repo(c)}/access/${enc(c, 1)}`);
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  },
  {
    path: ["repos", "tokens", "list"],
    summary: "Your Git tokens for a repository (never anyone else's)",
    example: "agenticid repos tokens list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/tokens`);
      show(c, answer, () => lines3(answer.tokens.map((t) => [t.id, t.prefix, t.scope, t.status, iso2(t.expiresAt)]), ["ID", "TOKEN", "SCOPE", "STATUS", "EXPIRES"], "No tokens yet"));
    }
  },
  {
    path: ["repos", "tokens", "create"],
    summary: "Create a Git token for yourself; its secret is printed once",
    example: "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
    positionals: [REPO_ARG],
    flags: [
      { name: "scope", type: "string", description: "read (clone, fetch, pull) or write (also push)" },
      { name: "expires-in", type: "number", description: "Seconds, 60 to 7776000 (default 86400)" }
    ],
    auth: true,
    run: async (c) => {
      const scope = need(c, "scope");
      if (scope !== "read" && scope !== "write") throw usage3("--scope must be read or write");
      const expiresIn = num(c, "expires-in");
      const answer = await c.call("POST", `${repo(c)}/tokens`, { scope, ...expiresIn === void 0 ? {} : { expiresIn } });
      show(c, answer, () => `${answer.secret}

Shown once. Use it as the Git password (any username). It expires ${iso2(answer.token.expiresAt)}.
`);
    }
  },
  {
    path: ["repos", "tokens", "revoke"],
    summary: "Revoke one of your Git tokens",
    example: "agenticid repos tokens revoke rp_abc123 rt_abc123",
    positionals: [REPO_ARG, { name: "token", description: "Token id (rt_\u2026, see `repos tokens list`)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `${repo(c)}/tokens/${enc(c, 1)}`);
      show(c, answer, () => `Revoked ${answer.id}
`);
    }
  },
  {
    path: ["repos", "activity"],
    summary: "What happened to a repository, as far as you may see it",
    example: "agenticid repos activity rp_abc123",
    positionals: [REPO_ARG],
    flags: [LIMIT, { name: "cursor", type: "string", description: "The `next` value of the previous page" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `${repo(c)}/activity${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines3(answer.events.map((e) => [e.at.replace("T", " ").slice(0, 16), e.title, e.actor.name, [e.subject?.name, e.detail].filter(Boolean).join(" \xB7 ")]), ["WHEN", "WHAT", "BY", "ABOUT"], "Nothing yet") + (answer.next ? `More: --cursor ${answer.next}
` : ""));
    }
  }
];

// cli/src/drive-commands.ts
var PAGE3 = [
  { name: "limit", type: "number", description: "How many (1 to 500)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var DRIVE_ARG = { name: "drive", description: "Drive id (drv_\u2026) or its exact name; `My Drive` is yours", required: true };
var NODE_ARG = { name: "node", description: "File or folder id (nd_\u2026, see `drive ls`)", required: true };
async function driveId(c, ref) {
  if (/^drv_/.test(ref)) return ref;
  const { drives } = await c.call("GET", "/v1/drives");
  const found = drives.filter((d) => d.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) throw new CliError("not_found", `No single drive named "${ref}" (use its id, which starts with drv_)`, EXIT.refused);
  return found[0].id;
}
var drive = async (c, i = 0) => encodeURIComponent(await driveId(c, pos(c, i)));
var size = (n) => n === null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : `${(n / 1048576).toFixed(1)} MiB`;
var iso3 = (ms) => new Date(ms).toISOString().replace("T", " ").replace(/:\d\d\.\d+Z$/, "Z");
var driveRow = (d) => [d.id, d.name, d.kind === "private" ? "private" : "shared", d.role, d.owner.name, d.storage];
var DRIVE_HEAD = ["ID", "NAME", "KIND", "YOUR ROLE", "OWNER", "STORAGE"];
var nodeRow = (n) => [n.id, n.kind, n.name, size(n.size), iso3(n.updatedAt)];
var NODE_HEAD = ["ID", "KIND", "NAME", "SIZE", "UPDATED"];
var grantRow2 = (g) => [g.id, g.subject.type, g.subject.name + (g.subject.archived ? " (archived)" : ""), g.role];
var GRANT_HEAD2 = ["ID", "TYPE", "SUBJECT", "ROLE"];
var one = (d) => `${d.name}
Id       ${d.id}
Kind     ${d.kind}
Your role ${d.role}
Owner    ${d.owner.name}
Storage  ${d.storage}
`;
var driveCommands = [
  {
    path: ["drive", "list"],
    summary: "List your drives: My Drive first, then the Shared Drives you own or were given",
    example: "agenticid drive list",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", "/v1/drives");
      show(c, answer, () => table(answer.drives.map(driveRow), DRIVE_HEAD));
    }
  },
  {
    path: ["drive", "create"],
    summary: "Create a Shared Drive you own",
    example: 'agenticid drive create --name "Research"',
    positionals: [],
    flags: [{ name: "name", type: "string", description: "The drive's name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", "/v1/drives", { name: need(c, "name") });
      show(c, answer, () => `Created ${answer.drive.name} (${answer.drive.id}), storage ${answer.drive.storage}
`);
    }
  },
  {
    path: ["drive", "get"],
    summary: "Show one drive you can see, with your role on it",
    example: 'agenticid drive get "My Drive"',
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}`);
      show(c, answer, () => one(answer.drive));
    }
  },
  {
    path: ["drive", "rename"],
    summary: "Rename a Shared Drive (owner)",
    example: 'agenticid drive rename Research --name "Market research"',
    positionals: [DRIVE_ARG],
    flags: [{ name: "name", type: "string", description: "The new name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/drives/${await drive(c)}`, { name: need(c, "name") });
      show(c, answer, () => `Renamed to ${answer.drive.name}
`);
    }
  },
  {
    path: ["drive", "provision"],
    summary: "Retry creating a drive's storage bucket (owner or editor); safe to repeat",
    example: "agenticid drive provision Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/provision`);
      show(c, answer, () => `${answer.drive.name}: storage ${answer.drive.storage}
`);
    }
  },
  {
    path: ["drive", "ls"],
    summary: "List the folders and files of a folder, or of the drive's root",
    example: "agenticid drive ls Research --parent nd_abc123 --q report",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
      { name: "q", type: "string", description: "Keep the names that contain this text, in this folder only" },
      ...PAGE3
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/nodes${query({ parent: str(c, "parent"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      const where = `/${answer.path.map((n) => n.name).join("/")}`;
      show(c, answer, () => `${where}
${answer.items.length ? table(answer.items.map(nodeRow), NODE_HEAD) : "Empty\n"}${answer.next ? `More: --cursor ${answer.next}
` : ""}`);
    }
  },
  {
    path: ["drive", "mkdir"],
    summary: "Create a folder (owner or editor)",
    example: 'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
    positionals: [DRIVE_ARG],
    flags: [
      { name: "name", type: "string", description: "The folder's name" },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/folders`, { name: need(c, "name"), ...str(c, "parent") ? { parentId: str(c, "parent") } : {} });
      show(c, answer, () => `Created folder ${answer.node.name} (${answer.node.id})
`);
    }
  },
  {
    path: ["drive", "upload"],
    summary: "Upload a file from this computer (owner or editor; up to the API's size limit)",
    example: "agenticid drive upload Research ./report.pdf --parent nd_abc123 --name Q4.pdf",
    positionals: [DRIVE_ARG, { name: "path", description: "The file to upload", required: true }],
    flags: [
      { name: "name", type: "string", description: "The name in the drive (default: the file's own name)" },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
    ],
    auth: true,
    run: async (c) => {
      const path = pos(c, 1);
      const bytes2 = await c.io.readFile(path).catch(() => c.fail("usage", `Cannot read ${path}`, EXIT.usage));
      const name = str(c, "name") ?? path.split("/").pop();
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/files${query({ name, parent: str(c, "parent") })}`, void 0, void 0, false, { bytes: bytes2 });
      show(c, answer, () => `Uploaded ${answer.node.name} (${answer.node.id}, ${size(answer.node.size)})
`);
    }
  },
  {
    path: ["drive", "info"],
    summary: "Show one file's or folder's details",
    example: "agenticid drive info Research nd_abc123",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/files/${enc(c, 1)}`);
      const n = answer.node;
      show(c, answer, () => `${n.name}
Id       ${n.id}
Kind     ${n.kind}
Type     ${n.contentType ?? ""}
Size     ${size(n.size)}
Updated  ${iso3(n.updatedAt)}
`);
    }
  },
  {
    path: ["drive", "download"],
    summary: "Download a file's bytes",
    example: "agenticid drive download Research nd_abc123 --out report.pdf",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [
      { name: "out", type: "string", description: "Save to this path (otherwise the bytes go to standard output)" },
      { name: "range", type: "string", description: "Only these bytes, as an HTTP range, such as bytes=0-1023" },
      { name: "attachment", type: "boolean", description: "Ask for the download form instead of the inline preview" }
    ],
    auth: true,
    run: async (c) => {
      const path = `/v1/drives/${await drive(c)}/files/${enc(c, 1)}/content${query({ download: bool(c, "attachment") ? "1" : void 0 })}`;
      const range = str(c, "range");
      const bytes2 = await c.call("GET", path, void 0, void 0, true, range ? { headers: { range } } : void 0);
      const out = str(c, "out");
      if (!out) return c.io.bytes(bytes2);
      await c.io.writeFile(out, bytes2);
      show(c, { path: out, sizeBytes: bytes2.length }, () => `Saved ${out} (${bytes2.length} bytes)
`);
    }
  },
  {
    path: ["drive", "grants", "list"],
    summary: "Show who has access to a Shared Drive (owner)",
    example: "agenticid drive grants list Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/grants`);
      show(c, answer, () => `Owner  ${answer.owner.name}
${answer.grants.length ? table(answer.grants.map(grantRow2), GRANT_HEAD2) : "No grants\n"}`);
    }
  },
  {
    path: ["drive", "grants", "set"],
    summary: "Give an agent or an agent team access, or change its role (owner)",
    example: "agenticid drive grants set Research --agent ada --role editor",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: an id, slug or address" },
      { name: "team", type: "string", description: "The agent team: an id or its exact name" },
      { name: "role", type: "string", description: "viewer or editor" }
    ],
    auth: true,
    run: async (c) => {
      const agent2 = str(c, "agent");
      const team2 = str(c, "team");
      if (!agent2 === !team2) throw new CliError("usage", "Give exactly one of --agent or --team", EXIT.usage);
      const role2 = need(c, "role");
      if (!["viewer", "editor"].includes(role2)) throw new CliError("usage", "--role is viewer or editor", EXIT.usage);
      const body = agent2 ? { subjectType: "agent", subjectId: await agentId(c, agent2), role: role2 } : { subjectType: "team", subjectId: await teamId(c, team2), role: role2 };
      const answer = await c.call("PUT", `/v1/drives/${await drive(c)}/grants`, body);
      show(c, answer, () => `${answer.grant.subject.name} is now ${answer.grant.role} (${answer.grant.id})
`);
    }
  },
  {
    path: ["drive", "grants", "remove"],
    summary: "Remove one grant (owner); the subject's other grants, such as through a team, stay",
    example: "agenticid drive grants remove Research gr_abc123",
    positionals: [DRIVE_ARG, { name: "grant", description: "Grant id (see `drive grants list`)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `/v1/drives/${await drive(c)}/grants/${enc(c, 1)}`);
      show(c, answer, () => "Removed\n");
    }
  },
  {
    path: ["drive", "candidates"],
    summary: "List the agents and teams the owner can share the drive with or hand it to",
    example: "agenticid drive candidates Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/drives/${await drive(c)}/candidates`);
      show(c, answer, () => {
        const rows = [...answer.teams.map((t) => ["team", t.id, t.label]), ...answer.agents.map((a) => ["agent", a.id, `${a.name} (${a.slug})`])];
        return rows.length ? table(rows, ["TYPE", "ID", "NAME"]) : "Nobody to share with\n";
      });
    }
  },
  {
    path: ["drive", "transfer"],
    summary: "Transfer a Shared Drive to another agent (owner); you keep Editor access",
    example: "agenticid drive transfer Research ada --yes",
    positionals: [DRIVE_ARG, { name: "agent", description: "The new owner: an id, slug or address", required: true }],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Transferring a drive's ownership");
      const answer = await c.call("POST", `/v1/drives/${await drive(c)}/transfer`, { agentId: await agentId(c, pos(c, 1)) });
      show(c, answer, () => `Transferred ${clip(answer.drive.name, 60)}; your role is now ${answer.drive.role}
`);
    }
  }
];

// cli/src/planning-commands.ts
var AGENT = { name: "agent", type: "string", description: "Whose calendar or tasks: agent id or slug (default: you). Changing someone else's needs a manager key" };
var PAGE4 = [
  { name: "limit", type: "number", description: "How many (default 100)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" }
];
var more3 = (answer) => answer.next ? `More: --cursor ${answer.next}
` : "";
var lines4 = (rows, head, empty) => rows.length ? table(rows, head) : `${empty}
`;
var agent = (c) => str(c, "agent");
var maybe2 = (c, name) => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : void 0;
};
var clean2 = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== void 0));
var GUEST_LINK = { name: "link", description: "The answer link from the invitation email (https://app.agenticid.cloud/rsvp/<token>), or just its token", required: true };
var guestToken = (c) => {
  const given2 = c.parsed.positionals[0] ?? "";
  const token = /\/rsvp\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(given2)?.[1] ?? (/^[A-Za-z0-9_-]+$/.test(given2) ? given2 : "");
  if (!token) throw new CliError("usage", "Give the answer link from the invitation email, or its token", EXIT.usage);
  return token;
};
var guestLines = (e) => `${e.title}
Organizer ${e.organizer}
When      ${e.when}
${e.location ? `Where     ${e.location}
` : ""}You       ${e.guest} (${e.response})
${e.notes ? `
${e.notes}
` : ""}`;
var EVENT_ARG = { name: "event", description: "Event id (ce_\u2026)", required: true };
var TASK_ARG = { name: "task", description: "Task id (tk_\u2026)", required: true };
var LIST_ARG = { name: "list", description: "List id (tl_\u2026)", required: true };
var EVENT_FLAGS = [
  { name: "title", type: "string", description: "Event title" },
  { name: "start", type: "string", description: "Start: 2026-12-14T09:00:00+04:00 (a time without an offset is Dubai time), or a day for an all-day event" },
  { name: "end", type: "string", description: "End: after the start (timed), or the last day (all-day). Default: one hour after start / the start day" },
  { name: "all-day", type: "boolean", description: "A whole-day event (--no-all-day for a timed one)" },
  { name: "repeat", type: "string", description: "none, daily, weekly or monthly" },
  { name: "guest", type: "list", description: "Guest email address (repeat the flag or comma-separate). Agents of the workspace get an invitation" },
  { name: "location", type: "string", description: "A place or a meeting link" },
  { name: "notes", type: "string", description: "Notes" }
];
var eventRow = (e) => [e.id, e.allDay ? `${e.start} (all day)` : when(e.start), e.title, e.repeat === "none" ? "" : e.repeat, e.role === "guest" ? `guest: ${e.response}` : "organizer"];
var eventLines = (e) => `${e.title}
Id        ${e.id}
Start     ${e.start}
End       ${e.end}${e.allDay ? " (all day, last day)" : ""}
Repeat    ${e.repeat}
Organizer ${e.organizer ? `${e.organizer.name} (${e.organizer.slug})` : "?"}
You are   ${e.role}${e.response ? ` (${e.response})` : ""}
${e.location ? `Where     ${e.location}
` : ""}${e.guests.length ? `Guests    ${e.guests.map((g) => `${g.email} [${g.response}]`).join(", ")}
` : ""}${e.notes ? `
${e.notes}
` : ""}`;
var eventPage = (answer) => lines4(answer.events.map(eventRow), ["ID", "WHEN", "TITLE", "REPEAT", "YOU"], "No events") + more3(answer);
var taskRow = (t) => [t.id, t.done ? "[x]" : "[ ]", clip(t.title, 50), t.dueDate ?? "", t.priority, t.status, t.assignee?.slug ?? "unassigned", t.list.name];
var TASK_HEAD = ["ID", "", "TASK", "DUE", "PRIORITY", "STATUS", "ASSIGNEE", "LIST"];
var nothing = (value) => value === void 0 ? void 0 : /^(none|unassigned|)$/i.test(value) ? null : value;
var TASK_FLAGS = [
  { name: "title", type: "string", description: "Task title" },
  { name: "notes", type: "string", description: "Notes" },
  { name: "assignee", type: "string", description: "Agent id or slug; `none` for Unassigned. Shared list: an active member of its team. Personal list: its owner" },
  { name: "due", type: "string", description: "Due day, YYYY-MM-DD; `none` to clear" },
  { name: "status", type: "string", description: "todo, in_progress or done" },
  { name: "priority", type: "string", description: "low, normal, high or urgent" }
];
var taskBody = (c) => clean2({ title: str(c, "title"), notes: str(c, "notes"), assignee: nothing(str(c, "assignee")), dueDate: nothing(str(c, "due")), status: str(c, "status"), priority: str(c, "priority") });
var listRow = (l) => [l.id, l.name, l.access === "shared" ? `shared: ${l.team?.name ?? ""}` : "personal", String(l.openCount), String(l.taskCount)];
var planningCommands = [
  // ---- calendar ----
  {
    path: ["calendar", "events", "list"],
    summary: "List events on a calendar in a range (organized and invited to)",
    example: "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
    positionals: [],
    flags: [AGENT, { name: "from", type: "string", description: "Start of the range: a day or a time with an offset (default: today)" }, { name: "to", type: "string", description: "End of the range, exclusive (default: 62 days after --from; at most 400 days)" }, ...PAGE4],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/calendar/events${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => eventPage(answer));
    }
  },
  {
    path: ["calendar", "events", "get"],
    summary: "Show one event you organize or were invited to",
    example: "agenticid calendar events get ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, answer, () => eventLines(answer.event));
    }
  },
  {
    path: ["calendar", "events", "create"],
    summary: "Create an event; you become the organizer",
    example: 'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud',
    positionals: [],
    flags: [AGENT, ...EVENT_FLAGS],
    auth: true,
    run: async (c) => {
      const body = clean2({ title: need(c, "title"), start: need(c, "start"), end: str(c, "end"), allDay: maybe2(c, "all-day"), repeat: str(c, "repeat"), guests: c.parsed.flags.guest === void 0 ? void 0 : list(c, "guest"), location: str(c, "location"), notes: str(c, "notes") });
      const answer = await c.call("POST", `/v1/calendar/events${query({ agent: agent(c) })}`, body);
      show(c, answer, () => `Created ${answer.event.title} (${answer.event.id})
`);
    }
  },
  {
    path: ["calendar", "events", "update"],
    summary: "Change an event (organizer only); moving it asks every guest to answer again",
    example: "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
    positionals: [EVENT_ARG],
    flags: [AGENT, ...EVENT_FLAGS, { name: "clear-guests", type: "boolean", description: "Remove every guest" }],
    auth: true,
    run: async (c) => {
      const guests = bool(c, "clear-guests") ? [] : c.parsed.flags.guest === void 0 ? void 0 : list(c, "guest");
      const body = clean2({ title: str(c, "title"), start: str(c, "start"), end: str(c, "end"), allDay: maybe2(c, "all-day"), repeat: str(c, "repeat"), guests, location: str(c, "location"), notes: str(c, "notes") });
      if (!Object.keys(body).length) throw new CliError("usage", "Give at least one thing to change, such as --title or --start", EXIT.usage);
      const answer = await c.call("PATCH", `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`, body);
      show(c, answer, () => `Updated ${answer.event.title} (${answer.event.id})
`);
    }
  },
  {
    path: ["calendar", "events", "delete"],
    summary: "Delete an event (organizer only); a repeating event loses every occurrence",
    example: "agenticid calendar events delete ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, answer, () => answer.occurrencesRemoved ? "Deleted the event and all its occurrences\n" : "Deleted\n");
    }
  },
  {
    path: ["calendar", "events", "respond"],
    summary: "Answer an invitation: accepted, tentative or declined",
    example: "agenticid calendar events respond ce_abc123 --response tentative",
    positionals: [EVENT_ARG],
    flags: [AGENT, { name: "response", type: "string", description: "accepted, tentative or declined" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/calendar/events/${enc(c, 0)}/respond${query({ agent: agent(c) })}`, { response: need(c, "response") });
      show(c, answer, () => `You answered ${answer.event.response} to ${answer.event.title}
`);
    }
  },
  {
    path: ["calendar", "rsvp", "view"],
    summary: "Guest outside the workspace: read the invitation behind your private link (no sign-in, no key)",
    example: "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
    positionals: [GUEST_LINK],
    flags: [],
    run: async (c) => {
      const answer = await c.call("GET", `/v1/calendar/rsvp/${guestToken(c)}`, void 0, void 0, false, { anonymous: true });
      show(c, answer, () => guestLines(answer));
    }
  },
  {
    path: ["calendar", "rsvp", "answer"],
    summary: "Guest outside the workspace: answer accepted, tentative or declined on your private link (no sign-in, no key)",
    example: "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
    positionals: [GUEST_LINK],
    flags: [{ name: "response", type: "string", description: "accepted, tentative or declined" }],
    run: async (c) => {
      const answer = await c.call("POST", `/v1/calendar/rsvp/${guestToken(c)}`, { response: need(c, "response") }, void 0, false, { anonymous: true });
      show(c, answer, () => `You answered ${answer.response} to ${answer.title}
`);
    }
  },
  {
    path: ["calendar", "invitations"],
    summary: "List the events you were invited to (not the ones you organize)",
    example: "agenticid calendar invitations --response needs_response",
    positionals: [],
    flags: [AGENT, { name: "response", type: "string", description: "needs_response, accepted, tentative or declined" }, { name: "from", type: "string", description: "Start of the range (default: today)" }, { name: "to", type: "string", description: "End of the range, exclusive" }, ...PAGE4],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/calendar/invitations${query({ agent: agent(c), response: str(c, "response"), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => eventPage(answer));
    }
  },
  {
    path: ["calendar", "deadlines"],
    summary: "List open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
    example: "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
    positionals: [],
    flags: [AGENT, { name: "from", type: "string", description: "First day, YYYY-MM-DD" }, { name: "to", type: "string", description: "Last day, YYYY-MM-DD" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/calendar/task-deadlines${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to") })}`);
      show(c, answer, () => lines4(answer.deadlines.map((d) => [d.date, d.taskId, clip(d.title, 50), d.priority, d.list.name]), ["DUE", "TASK ID", "TITLE", "PRIORITY", "LIST"], "No task deadlines"));
    }
  },
  // ---- task lists ----
  {
    path: ["tasks", "lists", "list"],
    summary: "List the task lists you may open, with open counts",
    example: "agenticid tasks lists list",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks/lists${query({ agent: agent(c) })}`);
      show(c, answer, () => lines4(answer.lists.map(listRow), ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists"));
    }
  },
  {
    path: ["tasks", "lists", "get"],
    summary: "Show one list you may open",
    example: "agenticid tasks lists get tl_abc123",
    positionals: [LIST_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, answer, () => lines4([listRow(answer.list)], ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists"));
    }
  },
  {
    path: ["tasks", "lists", "create"],
    summary: "Create a list: personal, or shared with a team you belong to",
    example: 'agenticid tasks lists create --name "Launch" --team tm_abc123',
    positionals: [],
    flags: [AGENT, { name: "name", type: "string", description: "List name (unique among your personal lists, or in the team)" }, { name: "team", type: "string", description: "Team id (tm_\u2026) to share the list with; leave out for a personal list" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", `/v1/tasks/lists${query({ agent: agent(c) })}`, clean2({ name: need(c, "name"), team: str(c, "team") }));
      show(c, answer, () => `Created ${answer.list.name} (${answer.list.id})
`);
    }
  },
  {
    path: ["tasks", "lists", "update"],
    summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
    example: 'agenticid tasks lists update tl_abc123 --name "Launch plan"',
    positionals: [LIST_ARG],
    flags: [AGENT, { name: "name", type: "string", description: "New name" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`, { name: need(c, "name") });
      show(c, answer, () => `Renamed to ${answer.list.name}
`);
    }
  },
  {
    path: ["tasks", "lists", "delete"],
    summary: "Delete a list and every task in it",
    example: "agenticid tasks lists delete tl_abc123 --yes",
    positionals: [LIST_ARG],
    flags: [AGENT, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Deleting a list and its tasks");
      const answer = await c.call("DELETE", `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, answer, () => `Deleted the list and ${answer.tasksRemoved} task${answer.tasksRemoved === 1 ? "" : "s"}
`);
    }
  },
  {
    path: ["tasks", "teams"],
    summary: "List the teams you may share a new list with",
    example: "agenticid tasks teams",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks/teams${query({ agent: agent(c) })}`);
      show(c, answer, () => lines4(answer.teams.map((t) => [t.id, t.name, t.default ? "Default" : ""]), ["ID", "NAME", ""], "No teams"));
    }
  },
  // ---- tasks ----
  {
    path: ["tasks", "list"],
    summary: "List tasks of the lists you may open, with search and filters",
    example: "agenticid tasks list --list tl_abc123 --state open --q invoice --assignee none",
    positionals: [],
    flags: [
      AGENT,
      { name: "list", type: "string", description: "Only this list (tl_\u2026)" },
      { name: "state", type: "string", description: "open, done or all (default all)" },
      { name: "status", type: "string", description: "todo, in_progress or done" },
      { name: "q", type: "string", description: "Title or notes contain this text" },
      { name: "assignee", type: "string", description: "Agent id or slug, or `none` for Unassigned" },
      { name: "priority", type: "string", description: "low, normal, high or urgent" },
      { name: "due-from", type: "string", description: "Due on or after this day (YYYY-MM-DD)" },
      { name: "due-to", type: "string", description: "Due on or before this day (YYYY-MM-DD)" },
      ...PAGE4
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/tasks${query({ agent: agent(c), list: str(c, "list"), state: str(c, "state"), status: str(c, "status"), q: str(c, "q"), assignee: str(c, "assignee"), priority: str(c, "priority"), dueFrom: str(c, "due-from"), dueTo: str(c, "due-to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => lines4(answer.tasks.map(taskRow), TASK_HEAD, "No tasks") + more3(answer));
    }
  },
  {
    path: ["tasks", "get"],
    summary: "Show one task",
    example: "agenticid tasks get tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const { task: t } = await c.call("GET", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, { task: t }, () => `${t.title}
Id        ${t.id}
List      ${t.list.name} (${t.list.access})
Status    ${t.status}
Priority  ${t.priority}
Due       ${t.dueDate ?? "none"}
Assignee  ${t.assignee ? `${t.assignee.name} (${t.assignee.slug})` : "unassigned"}
${t.notes ? `
${t.notes}
` : ""}`);
    }
  },
  {
    path: ["tasks", "create"],
    summary: "Add a task to a list",
    example: 'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high',
    positionals: [],
    flags: [AGENT, { name: "list", type: "string", description: "The list (tl_\u2026)" }, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      need(c, "title");
      const answer = await c.call("POST", `/v1/tasks${query({ agent: agent(c) })}`, { list: need(c, "list"), ...taskBody(c) });
      show(c, answer, () => `Created ${answer.task.title} (${answer.task.id})
`);
    }
  },
  {
    path: ["tasks", "update"],
    summary: "Change a task (title, notes, assignee, due date, status, priority)",
    example: "agenticid tasks update tk_abc123 --status in_progress --due none",
    positionals: [TASK_ARG],
    flags: [AGENT, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      const body = taskBody(c);
      if (!Object.keys(body).length) throw new CliError("usage", "Give at least one thing to change, such as --title or --status", EXIT.usage);
      const answer = await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, body);
      show(c, answer, () => `Updated ${answer.task.title} (${answer.task.id})
`);
    }
  },
  {
    path: ["tasks", "done"],
    summary: "Mark a task done (the same as `tasks update --status done`)",
    example: "agenticid tasks done tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, { status: "done" });
      show(c, answer, () => `Done: ${answer.task.title}
`);
    }
  },
  {
    path: ["tasks", "reopen"],
    summary: "Reopen a done task (the same as `tasks update --status todo`)",
    example: "agenticid tasks reopen tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, { status: "todo" });
      show(c, answer, () => `Reopened: ${answer.task.title}
`);
    }
  },
  {
    path: ["tasks", "delete"],
    summary: "Delete a task",
    example: "agenticid tasks delete tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = await c.call("DELETE", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`);
      show(c, answer, () => "Deleted\n");
    }
  }
];

// cli/src/item-commands.ts
var REF_ARG = { name: "ref", description: "An item reference (task/tk_\u2026, row/<database>/<table>/<row>, file/\u2026) or its permanent link", required: true };
var lines5 = (rows, head, empty) => rows.length ? table(rows, head) : `${empty}
`;
var PAGE5 = [
  { name: "limit", type: "number", description: "Comments per page (default 50, at most 100)" },
  { name: "cursor", type: "string", description: "`next` from the previous page" }
];
var refOf = (c) => {
  const ref = pos(c, 0);
  if (!ref) throw new CliError("usage", "Give the item's reference or permanent link", EXIT.usage);
  return ref;
};
var REF_FLAG = { name: "ref", type: "string", description: "Only for a row comment kept in the database's own timeline (cm_\u2026): the row's reference" };
var itemCommands = [
  {
    path: ["items", "resolve"],
    summary: "Open an item from its reference or permanent link: title, parent, breadcrumbs and whether you may comment",
    example: "agenticid items resolve https://app.agenticid.cloud/app/items/task/tk_abc123",
    positionals: [REF_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/items/resolve${query({ ref: refOf(c) })}`);
      const i = answer.item;
      show(c, answer, () => `${i.typeLabel}  ${i.title}
Ref      ${i.ref}
Link     ${i.url}
Parent   ${i.parent.label} (${i.parent.ref ?? i.parent.path})
Path     ${i.breadcrumbs.map((b) => b.label).join(" > ")}
Comment  ${i.access.comment ? "you may comment" : "read only"}
`);
    }
  },
  {
    path: ["items", "comments", "list"],
    summary: "List the comments and replies on an item, oldest first",
    example: "agenticid items comments list task/tk_abc123 --limit 20",
    positionals: [REF_ARG],
    flags: PAGE5,
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/items/comments${query({ ref: refOf(c), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => `${answer.item.title}  ${answer.item.url}
` + lines5(answer.comments.map((m) => [m.id, m.parentId ? `  re ${m.parentId}` : "", when(m.createdAt), m.author.name, m.removed ? "(removed)" : `${clip(m.body, 70)}${m.editedAt ? " (edited)" : ""}`]), ["ID", "REPLY TO", "WHEN", "BY", "COMMENT"], "No comments") + (answer.next ? `More: --cursor ${answer.next}
` : ""));
    }
  },
  {
    path: ["items", "comments", "add"],
    summary: "Comment on an item, or reply to a comment of the same item",
    example: 'agenticid items comments add task/tk_abc123 --body "Done, see the file" --reply-to ic_abc123',
    positionals: [REF_ARG],
    flags: [{ name: "body", type: "string", description: "The comment text" }, { name: "reply-to", type: "string", description: "The id of the comment to reply to" }],
    auth: true,
    run: async (c) => {
      const answer = await c.call("POST", "/v1/items/comments", { ref: refOf(c), body: need(c, "body"), ...str(c, "reply-to") ? { parentId: str(c, "reply-to") } : {} });
      show(c, answer, () => `Added ${answer.comment.id}
`);
    }
  },
  {
    path: ["items", "comments", "edit"],
    summary: "Edit your comment",
    example: 'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
    positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text" }, REF_FLAG],
    auth: true,
    run: async (c) => {
      const answer = await c.call("PATCH", `/v1/items/comments/${enc(c, 0)}`, { body: need(c, "body"), ...str(c, "ref") ? { ref: str(c, "ref") } : {} });
      show(c, answer, () => `Edited ${answer.comment.id}
`);
    }
  },
  {
    path: ["items", "comments", "remove"],
    summary: "Remove your comment (replies stay in place)",
    example: "agenticid items comments remove ic_abc123 --yes",
    positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
    flags: [REF_FLAG, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Removing a comment");
      const answer = await c.call("DELETE", `/v1/items/comments/${enc(c, 0)}${query({ ref: str(c, "ref") })}`);
      show(c, answer, () => `Removed ${answer.id}
`);
    }
  }
];

// cli/src/search-commands.ts
var searchCommands = [
  {
    path: ["search"],
    summary: "Search drive files, mail, database rows, tasks, calendar events and agents you may open, by keyword and meaning",
    example: 'agenticid search "invoice from March" --in drive --limit 10',
    positionals: [{ name: "query", description: "What to look for. Quote it when it has spaces. A typed in:<scope> works too", required: true }],
    flags: [
      { name: "in", type: "string", description: "Where: all (default), drive, inbox, databases, tasks, calendar, agents, or the reference or link of a drive, folder, database, table, task list, calendar or inbox" },
      { name: "limit", type: "number", description: "Results per page (default 20, at most 50)" },
      { name: "cursor", type: "string", description: "`next` from the previous page of the same search" }
    ],
    auth: true,
    run: async (c) => {
      const text = pos(c, 0)?.trim();
      if (!text) throw new CliError("usage", "Give something to search for", EXIT.usage);
      const answer = await c.call("GET", `/v1/search${query({ query: text, scope: str(c, "in"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(
        c,
        answer,
        () => `Searching ${answer.scope.label}
` + (answer.results.length ? table(
          answer.results.map((r) => [r.typeLabel, clip(r.title, 40), clip(r.path.map((p) => p.label).join(" > "), 40), r.date ? when(r.date) : "", r.url]),
          ["TYPE", "TITLE", "IN", "CHANGED", "LINK"]
        ) + answer.results.map((r) => `
${clip(r.title, 40)}: ${r.snippet}`).join("") + "\n" : "No results\n") + (answer.next ? `More: --cursor ${answer.next}
` : "")
      );
    }
  }
];

// cli/src/commands.ts
var TYPES = { txt: "text/plain", md: "text/markdown", csv: "text/csv", json: "application/json", html: "text/html", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif" };
var base64 = (bytes2) => Buffer.from(bytes2).toString("base64");
async function bodyOf(c) {
  const text = str(c, "text");
  const textFile = str(c, "text-file");
  if (text !== void 0 && textFile !== void 0) throw new CliError("usage", "Use --text or --text-file, not both", EXIT.usage);
  let body;
  if (textFile !== void 0) {
    body = textFile === "-" ? await c.io.stdin() : new TextDecoder().decode(await c.io.readFile(textFile).catch(() => c.fail("usage", `Cannot read ${textFile}`, EXIT.usage)));
  } else if (text !== void 0) {
    body = text === "-" ? await c.io.stdin() : text;
  }
  if (!body?.trim()) throw new CliError("usage", "Give the message with --text, --text-file or `--text -` (standard input)", EXIT.usage);
  const htmlFile = str(c, "html-file");
  const html = htmlFile ? new TextDecoder().decode(await c.io.readFile(htmlFile).catch(() => c.fail("usage", `Cannot read ${htmlFile}`, EXIT.usage))) : void 0;
  const attachments = [];
  for (const path of list(c, "attach")) {
    const bytes2 = await c.io.readFile(path).catch(() => c.fail("usage", `Cannot read ${path}`, EXIT.usage));
    const filename = path.split("/").pop();
    const type = TYPES[filename.split(".").pop().toLowerCase()];
    attachments.push({ filename, ...type ? { contentType: type } : {}, content: base64(bytes2) });
  }
  return { text: body, ...html ? { html } : {}, ...attachments.length ? { attachments } : {} };
}
var bodyFlags = [
  { name: "text", type: "string", description: "Message text, or - to read it from standard input" },
  { name: "text-file", type: "string", description: "Read the message text from a file, or - for standard input" },
  { name: "html-file", type: "string", description: "Optional HTML version, read from a file" },
  { name: "attach", type: "list", description: "Attach a file (repeat the flag or separate paths with commas; 10 files, 10 MiB in all)" }
];
function sentLine(c, answer) {
  const m = answer.message;
  const rejected = answer.rejected ?? [];
  let out = `Sent ${m.id} to ${people(m.to)}${m.cc.length ? ` (cc ${people(m.cc)})` : ""}
Thread ${m.threadId}
`;
  if (rejected.length) out += `Not accepted: ${rejected.map((r) => `${r.address} (${r.code})`).join(", ")}
`;
  return out;
}
var agentRow = (a) => [a.slug, a.displayName, a.status, a.address ?? "", a.title ?? ""];
var roleFlag = { name: "role", type: "string", description: "Admin only: agent or admin. Changes access for every key of the agent immediately." };
var agentFlags = [
  { name: "name", type: "string", description: "Display name" },
  { name: "title", type: "string", description: "Job title" },
  { name: "team", type: "string", description: "Team" },
  { name: "manager", type: "string", description: "Manager: an agent id or slug, or `none`" },
  { name: "can-create-teams", type: "boolean", description: "Whether the agent may create teams (--no-can-create-teams switches it off; manager key)" },
  ...avatarOptions
];
async function profileFields(c) {
  const out = {};
  const avatar = avatarFlags(c);
  if (avatar) out.avatar = avatar;
  if (c.parsed.flags["can-create-teams"] !== void 0) out.canCreateTeams = c.parsed.flags["can-create-teams"];
  if (str(c, "name") !== void 0) out.displayName = str(c, "name");
  if (str(c, "title") !== void 0) out.title = str(c, "title");
  if (str(c, "team") !== void 0) out.team = str(c, "team");
  const manager = str(c, "manager");
  if (manager !== void 0) out.managerId = manager === "none" ? null : await agentId(c, manager);
  return out;
}
var MCP_URL_PATH = "/mcp";
function mcpConfig(c) {
  const url = `${c.apiUrl}${MCP_URL_PATH}`;
  const key = bool(c, "with-key") && c.key ? c.key : "<your AgenticID key>";
  const format = str(c, "format") ?? "all";
  const snippets = {
    openbot: { name: "agenticid", url, headers: { Authorization: `Bearer ${key}` }, note: "Save it as an MCP server in OpenBot (save_mcp_server) with this Authorization header" },
    "claude-code": `claude mcp add --transport http agenticid ${url} --header "Authorization: Bearer ${key}"`,
    json: { mcpServers: { agenticid: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } } }
  };
  if (format !== "all" && !(format in snippets)) throw new CliError("usage", "--format is openbot, claude-code or json", EXIT.usage);
  const chosen = format === "all" ? snippets : { [format]: snippets[format] };
  if (c.json) return c.io.out(pretty(chosen));
  const parts = Object.entries(chosen).map(([name, value]) => `# ${name}
${typeof value === "string" ? value : JSON.stringify(value, null, 2)}
`);
  c.io.out(`${parts.join("\n")}`);
}
var base = [
  {
    path: ["login"],
    summary: "Save a key so later commands are signed in",
    example: "agenticid login --key ia_live_...   (or: agenticid login, then paste the key)",
    positionals: [],
    flags: [{ name: "key", type: "string", description: "The key (otherwise AGENTICID_API_KEY or a hidden prompt)" }],
    run: async (c) => {
      let key = str(c, "key") ?? c.io.env.AGENTICID_API_KEY;
      if (!key) key = await c.io.secret("AgenticID key: ") ?? (await c.io.stdin()).trim();
      key = key?.trim();
      if (!key) throw new CliError("usage", "No key given. Create one on the agent's page in the console", EXIT.usage);
      const me = await c.call("GET", "/v1/me", void 0, key);
      const config = await readConfig(c.io);
      config.profiles[c.profile] = { key, ...c.apiUrl !== DEFAULT_API_URL ? { apiUrl: c.apiUrl } : {} };
      await writeConfig(c.io, config);
      show(c, { profile: c.profile, agent: me.agent, scopes: me.scopes }, () => `Signed in as ${me.agent.displayName} <${me.agent.address}> (profile ${c.profile})
`);
    }
  },
  {
    path: ["logout"],
    summary: "Forget the saved key",
    example: "agenticid logout --profile work",
    positionals: [],
    flags: [{ name: "all", type: "boolean", description: "Forget every profile" }],
    run: async (c) => {
      const config = await readConfig(c.io);
      const had = bool(c, "all") ? Object.keys(config.profiles) : c.profile in config.profiles ? [c.profile] : [];
      if (bool(c, "all")) config.profiles = {};
      else delete config.profiles[c.profile];
      await writeConfig(c.io, config);
      show(c, { loggedOut: had }, () => had.length ? `Signed out of ${had.join(", ")}
` : "Nothing was saved\n");
    }
  },
  {
    path: ["whoami"],
    summary: "Show the agent this key belongs to",
    example: "agenticid whoami --json",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const me = await c.call("GET", "/v1/me");
      const data = { ...me, profile: c.profile, apiUrl: c.apiUrl, keySource: c.keySource };
      show(c, data, () => `${me.agent.displayName} <${me.agent.address}>
Role     ${me.agent.role ?? "agent"}
Status   ${me.agent.status}
Scopes   ${me.scopes.join(" ")}
Profile  ${c.profile} (${c.keySource})
API      ${c.apiUrl}
`);
    }
  },
  {
    path: ["mail", "list"],
    summary: "List your mail, newest first",
    example: "agenticid mail list --unread --limit 10",
    positionals: [],
    flags: [
      { name: "direction", type: "string", description: "in (received) or out (sent)" },
      { name: "unread", type: "boolean", description: "Only received mail you have not read" },
      { name: "thread", type: "string", description: "Only messages of this thread id" },
      { name: "q", type: "string", description: "Subject or sender contains this text" },
      { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const direction = str(c, "direction");
      if (direction && !["in", "out"].includes(direction)) throw new CliError("usage", "--direction is in or out", EXIT.usage);
      const answer = await c.call("GET", `/v1/me/messages${query({ direction, unread: c.parsed.flags.unread === true ? true : void 0, thread: str(c, "thread"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => {
        if (!answer.messages.length) return "No messages\n";
        const rows = answer.messages.map((m) => [m.id, when(m.at), m.direction === "out" ? "sent" : m.read ? "read" : "NEW", clip(person(m.direction === "out" ? m.to[0] : m.from), 32), clip(m.subject, 60)]);
        return table(rows, ["ID", "WHEN", "", "WITH", "SUBJECT"]) + (answer.next ? `More: --cursor ${answer.next}
` : "");
      });
    }
  },
  {
    path: ["mail", "read"],
    summary: "Read one message",
    example: "agenticid mail read msg_abc123",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/me/messages/${enc(c, 0)}`);
      const m = answer.message;
      show(c, answer, () => {
        const files = m.files.length ? `Files    ${m.files.map((f) => `${f.filename} (${f.id}, ${f.sizeBytes} bytes)`).join(", ")}
` : "";
        return `From     ${person(m.from)}
To       ${people(m.to)}
${m.cc.length ? `Cc       ${people(m.cc)}
` : ""}Date     ${when(m.at)}
Subject  ${m.subject}
Thread   ${m.threadId}
${files}
${m.body}
`;
      });
    }
  },
  {
    path: ["mail", "send"],
    summary: "Send a new email from your own address",
    example: 'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
    positionals: [],
    flags: [
      { name: "to", type: "list", description: "Recipient (repeat the flag or separate with commas)" },
      { name: "cc", type: "list", description: "Cc recipient" },
      { name: "bcc", type: "list", description: "Bcc recipient" },
      { name: "subject", type: "string", description: "Subject (one line)" },
      ...bodyFlags
    ],
    auth: true,
    run: async (c) => {
      if (!list(c, "to").length) throw new CliError("usage", "--to is required", EXIT.usage);
      const subject2 = need(c, "subject");
      const payload = { to: list(c, "to"), cc: list(c, "cc"), bcc: list(c, "bcc"), subject: subject2, ...await bodyOf(c) };
      const answer = await c.call("POST", "/v1/me/messages", payload);
      show(c, answer, () => sentLine(c, answer));
    }
  },
  {
    path: ["mail", "reply"],
    summary: "Answer a message in its thread",
    example: 'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
    positionals: [{ name: "id", description: "Id of the message to answer", required: true }],
    flags: [{ name: "all", type: "boolean", description: "Also answer everyone else on the message" }, ...bodyFlags],
    auth: true,
    run: async (c) => {
      const payload = { replyAll: bool(c, "all"), ...await bodyOf(c) };
      const answer = await c.call("POST", `/v1/me/messages/${enc(c, 0)}/reply`, payload);
      show(c, answer, () => sentLine(c, answer));
    }
  },
  {
    path: ["mail", "threads"],
    summary: "List your conversations, latest first",
    example: "agenticid mail threads --limit 5",
    positionals: [],
    flags: [
      { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/me/threads${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => {
        if (!answer.threads.length) return "No conversations\n";
        const rows = answer.threads.map((t) => [t.id, when(t.lastAt), String(t.messageCount), t.unreadCount ? `${t.unreadCount} new` : "", clip(t.subject, 60)]);
        return table(rows, ["ID", "LAST", "MSGS", "UNREAD", "SUBJECT"]) + (answer.next ? `More: --cursor ${answer.next}
` : "");
      });
    }
  },
  {
    path: ["mail", "thread"],
    summary: "Read a whole conversation, oldest message first",
    example: "agenticid mail thread msg_abc123",
    positionals: [{ name: "id", description: "Thread id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/me/threads/${enc(c, 0)}`);
      show(
        c,
        answer,
        () => answer.thread.messages.map((m) => `--- ${m.direction === "out" ? "sent" : "received"} ${when(m.at)}  ${m.id}
From ${person(m.from)}
To   ${people(m.to)}

${m.body}
`).join("\n")
      );
    }
  },
  {
    path: ["mail", "mark"],
    summary: "Mark a received message read or unread",
    example: "agenticid mail mark msg_abc123 --unread",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [
      { name: "read", type: "boolean", description: "Mark it read (the default)" },
      { name: "unread", type: "boolean", description: "Mark it unread" }
    ],
    auth: true,
    run: async (c) => {
      if (bool(c, "read") && bool(c, "unread")) throw new CliError("usage", "Use --read or --unread, not both", EXIT.usage);
      const answer = await c.call("PATCH", `/v1/me/messages/${enc(c, 0)}`, { read: !bool(c, "unread") });
      show(c, answer, () => `${answer.message.id} is ${answer.message.read ? "read" : "unread"}
`);
    }
  },
  {
    path: ["mail", "attachment"],
    summary: "Download one file of a message",
    example: "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
    positionals: [
      { name: "id", description: "Message id", required: true },
      { name: "attachmentId", description: "File id (see `mail read`)", required: true }
    ],
    flags: [{ name: "out", type: "string", description: "Save to this path (otherwise the bytes go to standard output)" }],
    auth: true,
    run: async (c) => {
      const bytes2 = await c.call("GET", `/v1/me/messages/${enc(c, 0)}/attachments/${enc(c, 1)}`, void 0, void 0, true);
      const out = str(c, "out");
      if (!out) return c.io.bytes(bytes2);
      await c.io.writeFile(out, bytes2);
      show(c, { path: out, sizeBytes: bytes2.length }, () => `Saved ${out} (${bytes2.length} bytes)
`);
    }
  },
  {
    path: ["agents", "list"],
    summary: "List the agents of your workspace, with search, a team filter and pages",
    example: "agenticid agents list --team Research --q ada --limit 10",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name, slug, title or team contains this text" },
      { name: "team", type: "string", description: "Only members of this team (id or name); All Agents (tm_all_\u2026) lists every active agent" },
      { name: "status", type: "string", description: "active, suspended, deactivated or all (default all)" },
      { name: "limit", type: "number", description: "How many (1 to 200, default 100)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" }
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")) : void 0;
      const answer = await c.call("GET", `/v1/agents${query({ q: str(c, "q"), teamId: t, status: str(c, "status"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`);
      show(c, answer, () => table(answer.agents.map(agentRow), ["SLUG", "NAME", "STATUS", "ADDRESS", "TITLE"]) + (answer.next ? `More: --cursor ${answer.next}
` : ""));
    }
  },
  {
    path: ["agents", "get"],
    summary: "Show one agent",
    example: "agenticid agents get billing-bot",
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = await c.call("GET", `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`);
      const a = answer.agent;
      show(c, answer, () => `${a.displayName} <${a.address}>
Id       ${a.id}
Role     ${a.role ?? "agent"}
Status   ${a.status}
Title    ${a.title}
Team     ${a.team}
Manager  ${a.managerId ?? "none"}
`);
    }
  },
  {
    path: ["agents", "create"],
    summary: "Create an agent and its mail address (needs a manager key)",
    example: 'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research',
    positionals: [],
    flags: [
      { name: "slug", type: "string", description: "The address part: <slug>.<workspace>@agenticid.cloud" },
      { name: "teams", type: "list", description: "Teams to join at creation (ids or names, repeat or separate with commas); every agent is in All Agents anyway. --team is the free-text label" },
      ...agentFlags
    ],
    auth: true,
    run: async (c) => {
      const teamIds = [];
      for (const ref of list(c, "teams")) teamIds.push(await teamId(c, ref));
      const answer = await c.call("POST", "/v1/agents", { slug: need(c, "slug"), displayName: need(c, "name"), ...teamIds.length ? { teamIds } : {}, ...await profileFields(c) });
      show(c, answer, () => `Created ${answer.agent.displayName} <${answer.agent.address}>
`);
    }
  },
  {
    path: ["agents", "update"],
    summary: "Change role (Admin) or profile fields (manager)",
    example: 'agenticid agents update billing-bot --title "Accountant"',
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [...agentFlags, roleFlag],
    auth: true,
    run: async (c) => {
      const fields = await profileFields(c);
      const role2 = str(c, "role");
      if (role2 !== void 0) fields.role = role2;
      if (!Object.keys(fields).length) throw new CliError("usage", "Give at least one of --name, --title, --team, --manager, --role", EXIT.usage);
      const answer = await c.call("PATCH", `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`, fields);
      show(c, answer, () => `Updated ${answer.agent.displayName}
`);
    }
  },
  {
    path: ["agents", "deactivate"],
    summary: "Deactivate an agent for good and revoke its keys (needs a manager key)",
    example: "agenticid agents deactivate billing-bot --yes",
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Deactivating an agent");
      const answer = await c.call("DELETE", `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)))}`);
      show(c, answer, () => `Deactivated ${answer.agent.displayName}
`);
    }
  },
  {
    path: ["keys", "create"],
    summary: "Admin: add one named key without replacing existing keys",
    example: "agenticid keys create --agent billing --name Invoices",
    positionals: [],
    flags: [
      { name: "agent", type: "string", description: "Required agent id, slug or address" },
      { name: "name", type: "string", description: "Required label for the new key" },
      roleFlag
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const target = await agentId(c, need(c, "agent"));
      const answer = await c.call("POST", `/v1/agents/${encodeURIComponent(target)}/keys`, { name, role: str(c, "role") });
      show(c, answer, () => `New key (shown once): ${answer.key}
`);
    }
  },
  {
    path: ["keys", "list"],
    summary: "List key metadata for yourself or, as Admin, the workspace",
    example: "agenticid keys list",
    positionals: [],
    flags: [{ name: "agent", type: "string", description: "Filter by agent (another requires Admin)" }],
    auth: true,
    run: async (c) => {
      const id = str(c, "agent") ? await agentId(c, str(c, "agent")) : void 0;
      const answer = await c.call("GET", id ? `/v1/agents/${encodeURIComponent(id)}/keys` : "/v1/keys");
      show(c, answer, () => table(answer.apiKeys.map((k) => [k.id, k.name ?? "", k.agentId, k.prefix + "\u2026", k.scopes.join(" "), when(k.createdAt), k.revokedAt ? "revoked" : k.lastUsedAt ? `used ${when(k.lastUsedAt)}` : "never used"]), ["ID", "NAME", "AGENT", "PREFIX", "SCOPES", "CREATED", "STATE"]));
    }
  },
  {
    path: ["keys", "rotate"],
    summary: "Admin: replace the calling key. With --agent (another agent) it adds a key for that agent",
    example: "agenticid keys rotate   (or: agenticid keys rotate --agent billing-bot --yes)",
    positionals: [],
    flags: [YES, { name: "agent", type: "string", description: "Issue a key for another agent (needs Admin; its other keys keep working); default is your own agent" }],
    auth: true,
    run: async (c) => {
      const me = (await c.call("GET", "/v1/me")).agent;
      const target = str(c, "agent") ? await agentId(c, str(c, "agent")) : me.id;
      const own = target === me.id;
      confirmed(c, own ? "Rotating a key (the current one stops working)" : "Issuing a key for another agent (it is shown once)");
      const answer = await c.call("POST", `/v1/agents/${encodeURIComponent(target)}/keys`);
      let saved = false;
      if (own && c.keySource === "file") {
        const config = await readConfig(c.io);
        config.profiles[c.profile] = { ...config.profiles[c.profile], key: answer.key };
        await writeConfig(c.io, config);
        saved = true;
      }
      const data = saved ? { apiKey: answer.apiKey, saved: true } : answer;
      show(c, data, () => saved ? `New key ${answer.apiKey.prefix}\u2026 saved to profile ${c.profile}
` : `New key (shown once): ${answer.key}
`);
    }
  },
  {
    path: ["keys", "revoke"],
    summary: "Revoke a key for good",
    example: "agenticid keys revoke key_abc123 --yes",
    positionals: [{ name: "id", description: "Key id (see `keys list`)", required: true }],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Revoking a key");
      const answer = await c.call("DELETE", `/v1/keys/${enc(c, 0)}`);
      show(c, answer, () => `Revoked ${answer.apiKey.id}
`);
    }
  },
  {
    path: ["mcp", "config"],
    summary: "Print how to connect an agent to its inbox over MCP",
    example: "agenticid mcp config --format claude-code",
    positionals: [],
    flags: [
      { name: "format", type: "string", description: "openbot, claude-code or json (default: all)" },
      { name: "with-key", type: "boolean", description: "Put your saved key in the snippet instead of a placeholder" }
    ],
    run: async (c) => mcpConfig(c)
  },
  {
    path: ["commands"],
    summary: "Print every command, flag and example as JSON",
    example: "agenticid commands | jq '.commands[].name'",
    positionals: [],
    flags: [],
    run: async (c) => c.io.out(pretty(commandTree(c.version)))
  },
  {
    path: ["version"],
    summary: "Print the version",
    example: "agenticid version",
    positionals: [],
    flags: [],
    run: async (c) => show(c, { version: c.version }, () => `agenticid ${c.version}
`)
  }
];
var commands = [...base.filter((c) => c.path[0] !== "keys" && c.path[0] !== "mcp" && c.path[0] !== "commands" && c.path[0] !== "version"), ...profileCommands, ...teamCommands, ...planningCommands, ...itemCommands, ...searchCommands, ...driveCommands, ...databasesCommands, ...reposCommands, ...base.filter((c) => ["keys", "mcp", "commands", "version"].includes(c.path[0]))];
function canTarget(path) {
  const group = path[0];
  const action = path.at(-1);
  return ["drive", "databases", "repos", "items", "search", "mail"].includes(group) && [
    "list",
    "get",
    "connect",
    "activity",
    "timeline",
    "overview",
    "usage",
    "candidates",
    "ls",
    "info",
    "download",
    "resolve",
    "search",
    "read",
    "thread",
    "threads",
    "attachment"
  ].includes(action);
}
for (const cmd of commands) {
  if (canTarget(cmd.path)) cmd.flags = [...cmd.flags, { name: "agent", type: "string", description: "Read for agent id or slug (Admin for another agent)" }];
}
function commandTree(version) {
  return {
    name: "agenticid",
    version,
    summary: "Email and identity for AI agents",
    exitCodes: { 0: "ok", 1: "usage", 2: "sign-in needed", 3: "API refused", 4: "network" },
    commands: commands.map((cmd) => ({
      name: cmd.path.join(" "),
      summary: cmd.summary,
      example: cmd.example,
      arguments: cmd.positionals.map((p) => ({ name: p.name, description: p.description, required: !!p.required })),
      flags: cmd.flags.map((f) => ({ name: f.name, type: f.type, description: f.description })),
      needsSignIn: !!cmd.auth
    }))
  };
}

// cli/src/main.ts
var VERSION = "1.0.1";
var FOOTER = `Output is JSON when piped or with --json. Errors are JSON on stderr: {"error":{"code","message"}}.
Exit codes: 0 ok, 1 usage, 2 sign-in needed, 3 the API refused, 4 network.
Sign in once with \`agenticid login\`, or set AGENTICID_API_KEY. Machine-readable help: \`agenticid commands\`.`;
var groups = ["mail", "agents", "keys", "mcp", "teams", "drive", "databases", "repos"];
function flagLine(name, type, description, short) {
  const left = `${short ? `-${short}, ` : "    "}--${name}${type === "boolean" ? "" : type === "list" ? " <a,b>" : type === "repeat" ? " <text>\u2026" : type === "number" ? " <n>" : " <text>"}`;
  return `  ${left.padEnd(30)}${description}`;
}
function topHelp() {
  const width = Math.max(...commands.map((c) => c.path.join(" ").length));
  const lines6 = commands.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`);
  return `agenticid ${VERSION}: email for AI agents

Usage: agenticid <command> [arguments] [flags]

Commands:
${lines6.join("\n")}

Run \`agenticid help <command>\` for the flags and an example.

${FOOTER}
`;
}
function commandHelp(cmd) {
  const args = cmd.positionals.map((p) => p.required ? `<${p.name}>` : `[${p.name}]`).join(" ");
  const flags = [...cmd.flags, ...GLOBAL_FLAGS];
  const argLines = cmd.positionals.map((p) => `  ${`<${p.name}>`.padEnd(30)}${p.description}`);
  return `agenticid ${cmd.path.join(" ")}: ${cmd.summary}

Usage: agenticid ${cmd.path.join(" ")}${args ? ` ${args}` : ""} [flags]
${argLines.length ? `
Arguments:
${argLines.join("\n")}
` : ""}
Flags:
${flags.map((f) => flagLine(f.name, f.type, f.description, f.short)).join("\n")}

Example:
  ${cmd.example.split("\n").join("\n  ")}
`;
}
function groupHelp(group) {
  const members = commands.filter((c) => c.path[0] === group);
  const width = Math.max(...members.map((c) => c.path.join(" ").length));
  return `agenticid ${group}

${members.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`).join("\n")}

Run \`agenticid help ${group} <command>\` for details.
`;
}
var findCommand = (words) => {
  for (const len of [3, 2, 1]) {
    const cmd = commands.find((c) => c.path.length === len && c.path.every((w, i) => w === words[i]));
    if (cmd) return { cmd, rest: words.slice(len) };
  }
  return { rest: words };
};
function isLocal(url) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}
function stripSlash(url) {
  return url.replace(/\/+$/, "");
}
async function run(argv, io2) {
  const emit = (error) => io2.err(`${JSON.stringify({ error })}
`);
  try {
    const wantsHelp = argv.includes("--help") || argv.includes("-h");
    const words = (argv[0] === "help" ? argv.slice(1) : argv).filter((w) => w !== "--help" && w !== "-h");
    if (!words.length) {
      io2.out(topHelp());
      return EXIT.ok;
    }
    const { cmd, rest } = findCommand(words);
    if (!cmd) {
      const group = words[0];
      if (groups.includes(group) && (words.length === 1 || wantsHelp)) {
        io2.out(groupHelp(group));
        return EXIT.ok;
      }
      throw new CliError("usage", `Unknown command "${words.filter((w) => !w.startsWith("-")).slice(0, 2).join(" ")}". Run \`agenticid help\``, EXIT.usage);
    }
    if (argv[0] === "help" || wantsHelp) {
      io2.out(commandHelp(cmd));
      return EXIT.ok;
    }
    const parsed = parseArgs(rest, [...cmd.flags, ...GLOBAL_FLAGS]);
    const required = cmd.positionals.filter((p) => p.required).length;
    if (parsed.positionals.length < required) {
      const missing = cmd.positionals[parsed.positionals.length];
      throw new CliError("usage", `Missing <${missing.name}>. Run \`agenticid help ${cmd.path.join(" ")}\``, EXIT.usage);
    }
    if (parsed.positionals.length > cmd.positionals.length) throw new CliError("usage", `Unexpected argument "${parsed.positionals[cmd.positionals.length]}"`, EXIT.usage);
    const config = await readConfig(io2);
    const envKey = io2.env.AGENTICID_API_KEY?.trim();
    const explicit = parsed.flags.profile ?? io2.env.AGENTICID_PROFILE;
    const select = !envKey && (cmd.auth || cmd.path[0] === "mcp" || cmd.path[0] === "logout" && !parsed.flags.all);
    const profile = explicit ?? (select ? await folderProfile(io2, config) : void 0) ?? "default";
    const saved = config.profiles[profile];
    const apiUrl = stripSlash(parsed.flags["api-url"] ?? io2.env.AGENTICID_API_URL ?? saved?.apiUrl ?? DEFAULT_API_URL);
    let url;
    try {
      url = new URL(apiUrl);
    } catch {
      throw new CliError("usage", `"${apiUrl}" is not a web address`, EXIT.usage);
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal(url))) {
      throw new CliError("usage", "The API address must start with https:// (a key is never sent unencrypted)", EXIT.usage);
    }
    const key = envKey || saved?.key || null;
    const keySource = envKey ? "env" : saved?.key ? "file" : null;
    const fail = (code, message, exit) => {
      throw new CliError(code, message, exit);
    };
    const call = async (method, path, body, keyOverride, raw, extra) => {
      const useKey = extra?.anonymous ? null : keyOverride ?? key;
      if (!useKey && !extra?.anonymous) fail("not_signed_in", "Not signed in. Run `agenticid login`, or set AGENTICID_API_KEY", EXIT.signIn);
      const target = parsed.flags.agent;
      if (canTarget(cmd.path) && method === "GET" && typeof target === "string" && !path.startsWith("/v1/agents")) {
        path += (path.includes("?") ? "&" : "?") + "agent=" + encodeURIComponent(target);
      }
      let response;
      try {
        response = await io2.fetch(`${apiUrl}${path}`, {
          method,
          headers: {
            ...useKey ? { authorization: `Bearer ${useKey}` } : {},
            "user-agent": `agenticid-cli/${VERSION}`,
            accept: raw ? "*/*" : "application/json",
            ...body !== void 0 ? { "content-type": "application/json" } : {},
            ...extra?.bytes ? { "content-type": "application/octet-stream" } : {},
            ...extra?.headers
          },
          ...body !== void 0 ? { body: JSON.stringify(body) } : {},
          ...extra?.bytes ? { body: extra.bytes } : {},
          signal: AbortSignal.timeout(3e4)
        });
      } catch (e) {
        const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
        throw new CliError("network", timeout ? `No answer from ${apiUrl} within 30 seconds` : `Cannot reach ${apiUrl}`, EXIT.network);
      }
      if (!response.ok) {
        let error = { code: `http_${response.status}`, message: `The API answered ${response.status}` };
        try {
          const parsedBody = await response.json();
          if (parsedBody.error?.code && parsedBody.error.message) error = { code: parsedBody.error.code, message: parsedBody.error.message };
        } catch {
        }
        throw new CliError(error.code, error.message, response.status === 401 ? EXIT.signIn : EXIT.refused);
      }
      if (raw) return new Uint8Array(await response.arrayBuffer());
      return response.json();
    };
    const ctx = { io: io2, parsed, json: parsed.flags.json === true || !io2.tty, profile, apiUrl, key, keySource, version: VERSION, call, fail };
    if (cmd.auth && !key) fail("not_signed_in", "Not signed in. Run `agenticid login`, or set AGENTICID_API_KEY", EXIT.signIn);
    await cmd.run(ctx);
    return EXIT.ok;
  } catch (e) {
    if (e instanceof CliError) {
      emit({ code: e.code, message: e.message });
      return e.exit;
    }
    emit({ code: "internal", message: e instanceof Error ? e.message : "Something went wrong" });
    return EXIT.usage;
  }
}

// cli/src/bin.ts
async function readAll(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
function secret(label) {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  return new Promise((resolve) => {
    process.stderr.write(label);
    const rl = createInterface({ input: process.stdin, terminal: true });
    const out = rl;
    out._writeToOutput = () => {
    };
    rl.question("", (answer) => {
      rl.close();
      process.stderr.write("\n");
      resolve(answer);
    });
  });
}
var configDir = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "agenticid");
var io = {
  env: process.env,
  tty: !!process.stdout.isTTY,
  stdin: () => readAll(process.stdin),
  secret,
  out: (text) => void process.stdout.write(text),
  bytes: (data) => void process.stdout.write(data),
  err: (text) => void process.stderr.write(text),
  fetch,
  configDir,
  async folderFile() {
    const handle = await open(".agenticid", constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return void 0;
    });
    if (!handle) return;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > 4096) throw Error();
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  },
  readFile: async (path) => new Uint8Array(await readFile(path)),
  writeFile: async (path, data) => {
    const private_ = path.startsWith(configDir);
    await mkdir(dirname(path), { recursive: true, ...private_ ? { mode: 448 } : {} });
    await writeFile(path, data, private_ ? { mode: 384 } : {});
    if (private_) {
      await chmod(path, 384);
      await chmod(dirname(path), 448);
    }
  }
};
process.exitCode = await run(process.argv.slice(2), io);
