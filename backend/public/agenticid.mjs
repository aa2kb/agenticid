#!/usr/bin/env node

// cli/src/can-target.ts
var GROUPS = /* @__PURE__ */ new Set([
  "drive",
  "databases",
  "repos",
  "items",
  "search",
  "mail"
]);
var READS = /* @__PURE__ */ new Set([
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
]);
function canTarget([group = "", ...rest]) {
  return GROUPS.has(group) && READS.has(rest.at(-1) ?? group);
}

// cli/src/add-target-flag.ts
var TARGET_FLAG = {
  name: "agent",
  type: "string",
  description: "Read for agent id or slug (Admin for another agent)"
};
function addTargetFlag(command) {
  return canTarget(command.path) ? { ...command, flags: [...command.flags, TARGET_FLAG] } : command;
}

// cli/src/api/write-query.ts
function writeQuery(values) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...values })) {
    const isList = Array.isArray(value);
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== void 0 && (isList || item !== "")) query.append(name, String(item));
    }
  }
  const text2 = query.toString();
  return text2 === "" ? "" : `?${text2}`;
}

// cli/src/api/write-operation-request.ts
function writeOperationRequest(name, input) {
  const { path: parts = {}, query = {}, body, bytes, key } = input;
  const values = new Map(Object.entries({ ...parts }));
  const [method = "", template = ""] = name.split(" ");
  const path = template.replaceAll(
    /\{(?<part>\w+)\}/gu,
    (_, part) => encodeURIComponent(values.get(part) ?? "")
  );
  return { method, path: `${path}${writeQuery(query)}`, body, bytes, key };
}

// cli/src/api/request-unchecked.ts
async function requestUnchecked(context, name, input) {
  const response = await context.send(writeOperationRequest(name, input));
  const answer = await response.json();
  return answer;
}

// cli/src/api/request.ts
async function request(context, name, input) {
  return requestUnchecked(context, name, input);
}

// cli/src/flags/page-flags.ts
var CURSOR_FLAG = {
  name: "cursor",
  type: "string",
  description: "The `next` value of the previous page"
};
var PAGE_FLAGS = [
  { name: "limit", type: "number", description: "How many (default 25)" },
  CURSOR_FLAG
];

// cli/src/types.ts
var CliError = class extends Error {
  code;
  exit;
  cooldown;
  constructor(code, message, { exit, cooldown }) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.exit = exit;
    this.cooldown = cooldown;
  }
};
var EXIT = { ok: 0, usage: 1, signIn: 2, refused: 3, network: 4 };

// cli/src/flags/usage-error.ts
function usageError(message) {
  return new CliError("usage", message, { exit: EXIT.usage });
}

// cli/src/flags/read-argument.ts
function readArgument({ parsed }, place) {
  const value = parsed.positionals[place];
  if (value === void 0 || value === "") throw usageError("Missing argument");
  return value;
}

// cli/src/flags/read-number.ts
function readNumber({ parsed }, name) {
  const value = parsed.flags[name];
  return typeof value === "number" ? value : void 0;
}

// cli/src/flags/read-text.ts
function readText({ parsed }, name) {
  const value = parsed.flags[name];
  return typeof value === "string" ? value : void 0;
}

// cli/src/flags/read-page.ts
function readPage(context) {
  return { limit: readNumber(context, "limit"), cursor: readText(context, "cursor") };
}

// cli/src/output/clip-text.ts
function clipText(text2, length) {
  const line = text2.replaceAll(/\s+/gu, " ").trim();
  return line.length > length ? `${line.slice(0, length - 1)}\u2026` : line;
}

// cli/src/output/describe-next-page.ts
function describeNextPage({ next }) {
  return next === void 0 || next === null || next === "" ? "" : `More: --cursor ${next}
`;
}

// cli/src/output/draw-table.ts
function drawTable(rows, header) {
  const all = [header, ...rows];
  const widths = header.map((_, i) => Math.max(...all.map((row) => (row[i] ?? "").length)));
  const lines = all.map((row) => {
    const cells = row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(widths[i] ?? 0));
    return cells.join("  ").trimEnd();
  });
  return `${lines.join("\n")}
`;
}

// cli/src/output/draw-list.ts
function drawList({ rows, header, empty }) {
  return rows.length > 0 ? drawTable(rows, header) : `${empty}
`;
}

// cli/src/output/write-json.ts
function writeJson(value) {
  return `${JSON.stringify(value, null, 2)}
`;
}

// cli/src/output/show-answer.ts
function showAnswer({ io, json }, answer, describe) {
  io.out(json ? writeJson(answer) : describe());
}

// cli/src/output/write-time.ts
function writeTime(time) {
  return time.replace("T", " ").replace(/:\d\d(?:\.\d+)?Z$/u, "Z");
}

// cli/src/teams/team-arguments.ts
var TEAM_ARGUMENT = {
  name: "team",
  description: "Team id (tm_\u2026) or its exact name",
  required: true
};
var AGENT_ARGUMENT = {
  name: "agent",
  description: "Agent id or slug",
  required: true
};

// cli/src/commands/agents/activity.ts
var TITLE_LENGTH = 70;
function drawEvent({ id, at, type, title }) {
  return [id, writeTime(at), type, clipText(title, TITLE_LENGTH)];
}
var agentsActivity = {
  path: ["agents", "activity"],
  summary: "List an agent's activity (received email, files, team, calendar, task and database actions), newest first, as far as you may see it",
  example: "agenticid agents activity ada --type email --limit 10",
  positionals: [AGENT_ARGUMENT],
  flags: [
    {
      name: "type",
      type: "string",
      description: "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile (default: all)"
    },
    ...PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/agents/{id}/activity", {
      path: { id: readArgument(context, 0) },
      query: { type: readText(context, "type"), ...readPage(context) }
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent(event));
      const header = ["ID", "WHEN", "TYPE", "WHAT"];
      return drawList({ rows, header, empty: "No activity" }) + describeNextPage(answer);
    });
  }
};

// cli/src/agents/write-avatar.ts
function writeAvatar({ shape, eyes, color }) {
  return `${shape} / ${eyes} / ${color}`;
}

// cli/src/commands/agents/avatar/get.ts
var agentsAvatarGet = {
  path: ["agents", "avatar", "get"],
  summary: "Show an agent's avatar",
  example: "agenticid agents avatar get ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const { agent } = await request(context, "GET /v1/agents/{id}/profile", { path });
    const { avatar } = agent;
    showAnswer(context, { avatar }, () => `${writeAvatar(avatar)}
`);
  }
};

// cli/src/commands/agents/avatar/randomize.ts
var agentsAvatarRandomize = {
  path: ["agents", "avatar", "randomize"],
  summary: "Pick and save a random avatar",
  example: "agenticid agents avatar randomize ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/agents/{id}/avatar/randomize", { path });
    showAnswer(context, answer, () => `Avatar saved: ${writeAvatar(answer.avatar)}
`);
  }
};

// cli/src/agents/avatar-flags.ts
var AVATAR_FLAGS = [
  {
    name: "avatar-shape",
    type: "string",
    description: "round, clover, soft, star, cloud or ripple"
  },
  { name: "avatar-eyes", type: "string", description: "oval, round or relaxed" },
  { name: "avatar-color", type: "string", description: "emerald, blue, violet, amber or rose" }
];

// cli/src/flags/has-values.ts
function hasValues(body) {
  return Object.values(body).some((value) => value !== void 0);
}

// cli/src/flags/read-filled-text.ts
function readFilledText(context, name) {
  const value = readText(context, name);
  return value === "" ? void 0 : value;
}

// cli/src/agents/read-avatar.ts
function readAvatar(context) {
  const avatar = {
    shape: readFilledText(context, "avatar-shape"),
    eyes: readFilledText(context, "avatar-eyes"),
    color: readFilledText(context, "avatar-color")
  };
  return hasValues(avatar) ? avatar : void 0;
}

// cli/src/commands/agents/avatar/set.ts
var agentsAvatarSet = {
  path: ["agents", "avatar", "set"],
  summary: "Save an agent's avatar (the agent itself or a manager key); what you leave out keeps its value",
  example: "agenticid agents avatar set ada --avatar-shape clover --avatar-eyes round --avatar-color rose",
  positionals: [AGENT_ARGUMENT],
  flags: AVATAR_FLAGS,
  auth: true,
  run: async (context) => {
    const body = readAvatar(context);
    if (!body) {
      throw usageError("Give at least one of --avatar-shape, --avatar-eyes, --avatar-color");
    }
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "PUT /v1/agents/{id}/avatar", { path, body });
    showAnswer(context, answer, () => `Avatar saved: ${writeAvatar(answer.avatar)}
`);
  }
};

// cli/src/agents/agent-flags.ts
var ROLE_FLAG = {
  name: "role",
  type: "string",
  description: "Admin only: agent or admin. Changes access for every key of the agent immediately."
};
var AGENT_FLAGS = [
  { name: "name", type: "string", description: "Display name" },
  { name: "title", type: "string", description: "Job title" },
  { name: "team", type: "string", description: "Team" },
  { name: "manager", type: "string", description: "Manager: an agent id or slug, or `none`" },
  {
    name: "can-create-teams",
    type: "boolean",
    description: "Whether the agent may create teams (--no-can-create-teams switches it off; manager key)"
  },
  ...AVATAR_FLAGS
];

// cli/src/flags/read-switch.ts
function readSwitch({ parsed }, name) {
  const value = parsed.flags[name];
  return typeof value === "boolean" ? value : void 0;
}

// cli/src/api/not-found.ts
function notFound(message) {
  return new CliError("not_found", message, { exit: EXIT.refused });
}

// cli/src/agents/find-agent-id.ts
var MOST = 200;
async function findAgentId(context, reference) {
  if (reference.startsWith("ag_")) return reference;
  const [slug] = reference.split(/[.@]/u);
  const { agents } = await request(context, "GET /v1/agents", { query: { q: slug, limit: MOST } });
  const found = agents.find((agent) => agent.slug === reference || agent.address === reference);
  if (found) return found.id;
  throw notFound(`No agent "${reference}" in your workspace`);
}

// cli/src/agents/read-profile.ts
async function readManagerId(context) {
  const manager = readText(context, "manager");
  if (manager === void 0) return void 0;
  return manager === "none" ? null : findAgentId(context, manager);
}
async function readProfile(context) {
  return {
    avatar: readAvatar(context),
    canCreateTeams: readSwitch(context, "can-create-teams"),
    displayName: readText(context, "name"),
    title: readText(context, "title"),
    team: readText(context, "team"),
    managerId: await readManagerId(context)
  };
}

// cli/src/flags/read-list.ts
function readList({ parsed }, name) {
  const value = parsed.flags[name];
  return Array.isArray(value) ? value : [];
}

// cli/src/flags/require-text.ts
function requireText(context, name) {
  const value = readFilledText(context, name);
  if (value === void 0) throw usageError(`--${name} is required`);
  return value;
}

// cli/src/teams/find-team-id.ts
var MOST2 = 100;
async function findTeamId(context, reference) {
  if (reference.startsWith("tm_")) return reference;
  const { teams } = await request(context, "GET /v1/teams", {
    query: { q: reference, status: "all", limit: MOST2 }
  });
  const name = reference.toLowerCase();
  const [found, ...others] = teams.filter((team) => team.name.toLowerCase() === name);
  if (found && others.length === 0) return found.id;
  throw notFound(`No single team named "${reference}" (use its id, which starts with tm_)`);
}

// cli/src/commands/agents/create.ts
async function readTeamIds(context) {
  const teams = readList(context, "teams");
  const ids = await Promise.all(teams.map(async (team) => findTeamId(context, team)));
  return ids.length > 0 ? ids : void 0;
}
var agentsCreate = {
  path: ["agents", "create"],
  summary: "Create an agent and its mail address (needs a manager key)",
  example: 'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research',
  positionals: [],
  flags: [
    {
      name: "slug",
      type: "string",
      description: "The address part: <slug>.<workspace>@mail.agenticid.cloud"
    },
    {
      name: "teams",
      type: "list",
      description: "Teams to join at creation (ids or names, repeat or separate with commas); every agent is in All Agents anyway. --team is the free-text label"
    },
    ...AGENT_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const teamIds = await readTeamIds(context);
    const names = { slug: requireText(context, "slug"), displayName: requireText(context, "name") };
    const answer = await request(context, "POST /v1/agents", {
      body: { ...await readProfile(context), ...names, teamIds }
    });
    const { displayName, address } = answer.agent;
    showAnswer(context, answer, () => `Created ${displayName} <${address ?? ""}>
`);
  }
};

// cli/src/agents/read-agent-id.ts
async function readAgentId(context) {
  return findAgentId(context, readArgument(context, 0));
}

// cli/src/flags/is-on.ts
function isOn({ parsed }, name) {
  return parsed.flags[name] === true;
}

// cli/src/flags/confirm-action.ts
var YES_FLAG = {
  name: "yes",
  type: "boolean",
  description: "Confirm (needed because this cannot be undone)"
};
function confirmAction(context, action) {
  if (isOn(context, "yes")) return;
  throw usageError(`${action} cannot be undone. Run it again with --yes to confirm`);
}

// cli/src/commands/agents/deactivate.ts
var agentsDeactivate = {
  path: ["agents", "deactivate"],
  summary: "Deactivate an agent for good and revoke its keys (needs a manager key)",
  example: "agenticid agents deactivate billing-bot --yes",
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Deactivating an agent");
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "DELETE /v1/agents/{id}", { path });
    showAnswer(context, answer, () => `Deactivated ${answer.agent.displayName}
`);
  }
};

// cli/src/output/draw-fields.ts
var WIDTH = 8;
function drawFields(fields, width = WIDTH) {
  const lines = fields.map(
    ([label, value]) => value === void 0 || value === null ? "" : `${label.padEnd(width)} ${value}
`
  );
  return lines.join("");
}

// cli/src/output/draw-card.ts
function drawCard({ heading, fields, width, text: text2 = "" }) {
  const paragraph = text2 === "" ? "" : `
${text2}
`;
  return `${heading}
${drawFields(fields, width)}${paragraph}`;
}

// cli/src/commands/agents/event.ts
function describeEvent(event) {
  return drawCard({
    heading: event.title,
    fields: [
      ["When", writeTime(event.at)],
      ["Type", `${event.type} (${event.action})`],
      ["By", event.actor?.name ?? "system"],
      ["Source", event.source ?? "not available to you"]
    ]
  });
}
var agentsEvent = {
  path: ["agents", "event"],
  summary: "Show the details of one activity event, with the link to its source when you may open it",
  example: "agenticid agents event ada email:msg_abc123",
  positionals: [
    AGENT_ARGUMENT,
    { name: "eventId", description: "Event id from `agents activity`", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/agents/{id}/activity/{eventId}", {
      path: { id: readArgument(context, 0), eventId: readArgument(context, 1) }
    });
    const { event } = answer;
    showAnswer(context, answer, () => describeEvent(event) + writeJson(event.detail));
  }
};

// cli/src/commands/agents/get.ts
function describeAgent(agent) {
  return drawCard({
    heading: `${agent.displayName} <${agent.address ?? ""}>`,
    fields: [
      ["Id", agent.id],
      ["Role", agent.role],
      ["Status", agent.status],
      ["Title", agent.title],
      ["Team", agent.team],
      ["Manager", agent.managerId ?? "none"]
    ]
  });
}
var agentsGet = {
  path: ["agents", "get"],
  summary: "Show one agent",
  example: "agenticid agents get billing-bot",
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "GET /v1/agents/{id}", { path });
    showAnswer(context, answer, () => describeAgent(answer.agent));
  }
};

// cli/src/teams/read-team-flag.ts
async function readTeamFlag(context) {
  const team = readFilledText(context, "team");
  return team === void 0 ? void 0 : findTeamId(context, team);
}

// cli/src/commands/agents/list.ts
function drawAgent({ slug, displayName, status, address, title }) {
  return [slug, displayName, status, address ?? "", title];
}
var agentsList = {
  path: ["agents", "list"],
  summary: "List the agents of your workspace, with search, a team filter and pages",
  example: "agenticid agents list --team Research --q ada --limit 10",
  positionals: [],
  flags: [
    { name: "q", type: "string", description: "Name, slug, title or team contains this text" },
    {
      name: "team",
      type: "string",
      description: "Only members of this team (id or name); All Agents (tm_all_\u2026) lists every active agent"
    },
    {
      name: "status",
      type: "string",
      description: "active, suspended, deactivated or all (default all)"
    },
    { name: "limit", type: "number", description: "How many (1 to 200, default 100)" },
    { name: "cursor", type: "string", description: "The `next` value of the previous page" }
  ],
  auth: true,
  run: async (context) => {
    const teamId = await readTeamFlag(context);
    const answer = await request(context, "GET /v1/agents", {
      query: {
        q: readText(context, "q"),
        teamId,
        status: readText(context, "status"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.agents.map((agent) => drawAgent(agent));
      const header = ["SLUG", "NAME", "STATUS", "ADDRESS", "TITLE"];
      return drawTable(rows, header) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/agents/profile.ts
function describeCounts({ counts }) {
  const { all, email, files, teams, calendar, tasks, databases, repositories, profile } = counts;
  return `${all} (email ${email}, files ${files}, teams ${teams}, calendar ${calendar}, tasks ${tasks}, databases ${databases}, repositories ${repositories}, profile ${profile})`;
}
function describeProfile(answer) {
  const { agent } = answer;
  const teams = answer.teams.map(({ name, role }) => `${name} (${role})`);
  return drawCard({
    heading: `${agent.displayName} <${agent.address ?? ""}>`,
    fields: [
      ["Avatar", writeAvatar(agent.avatar)],
      ["Teams", teams.length > 0 ? teams.join(", ") : "none"],
      ["Activity", describeCounts(answer)]
    ]
  });
}
var agentsProfile = {
  path: ["agents", "profile"],
  summary: "Show an agent's profile: avatar, teams and what you may see of its activity",
  example: "agenticid agents profile ada",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/agents/{id}/profile", { path });
    showAnswer(context, answer, () => describeProfile(answer));
  }
};

// cli/src/commands/agents/reactivate.ts
var agentsReactivate = {
  path: ["agents", "reactivate"],
  summary: "Reactivate a deactivated agent (needs a manager key); it rejoins All Agents, and needs new keys",
  example: "agenticid agents reactivate billing-bot",
  positionals: [AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/agents/{id}/reactivate", { path });
    showAnswer(context, answer, () => `Reactivated ${answer.agent.displayName}
`);
  }
};

// cli/src/commands/agents/update.ts
var agentsUpdate = {
  path: ["agents", "update"],
  summary: "Change role (Admin) or profile fields (manager)",
  example: 'agenticid agents update billing-bot --title "Accountant"',
  positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
  flags: [...AGENT_FLAGS, ROLE_FLAG],
  auth: true,
  run: async (context) => {
    const body = { ...await readProfile(context), role: readText(context, "role") };
    if (!hasValues(body)) {
      throw usageError("Give at least one of --name, --title, --team, --manager, --role");
    }
    const path = { id: await readAgentId(context) };
    const answer = await request(context, "PATCH /v1/agents/{id}", { path, body });
    showAnswer(context, answer, () => `Updated ${answer.agent.displayName}
`);
  }
};

// cli/src/commands/agents/index.ts
var AGENTS_COMMANDS = [
  agentsList,
  agentsGet,
  agentsCreate,
  agentsUpdate,
  agentsDeactivate,
  agentsProfile,
  agentsActivity,
  agentsEvent,
  agentsAvatarGet,
  agentsAvatarSet,
  agentsAvatarRandomize,
  agentsReactivate
];

// cli/src/planning/agent-flag.ts
var AGENT = {
  name: "agent",
  type: "string",
  description: "Whose calendar or tasks: agent id or slug (default: you). Changing someone else's needs a manager key"
};

// cli/src/planning/read-owner.ts
function readOwner(context) {
  return { agent: readText(context, "agent") };
}

// cli/src/commands/calendar/deadlines.ts
var TITLE_LENGTH2 = 50;
function drawDeadline({ date, taskId, title, priority, list }) {
  return [date, taskId, clipText(title, TITLE_LENGTH2), priority, list.name];
}
var calendarDeadlines = {
  path: ["calendar", "deadlines"],
  summary: "List open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
  example: "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
  positionals: [],
  flags: [
    AGENT,
    { name: "from", type: "string", description: "First day, YYYY-MM-DD" },
    { name: "to", type: "string", description: "Last day, YYYY-MM-DD" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/task-deadlines", {
      query: {
        ...readOwner(context),
        from: readText(context, "from"),
        to: readText(context, "to")
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.deadlines.map((deadline) => drawDeadline(deadline));
      const header = ["DUE", "TASK ID", "TITLE", "PRIORITY", "LIST"];
      return drawList({ rows, header, empty: "No task deadlines" });
    });
  }
};

// cli/src/calendar/event-flags.ts
var EVENT_FLAGS = [
  { name: "title", type: "string", description: "Event title" },
  {
    name: "start",
    type: "string",
    description: "Start: 2026-12-14T09:00:00+04:00 (a time without an offset is Dubai time), or a day for an all-day event"
  },
  {
    name: "end",
    type: "string",
    description: "End: after the start (timed), or the last day (all-day). Default: one hour after start / the start day"
  },
  {
    name: "all-day",
    type: "boolean",
    description: "A whole-day event (--no-all-day for a timed one)"
  },
  { name: "repeat", type: "string", description: "none, daily, weekly or monthly" },
  {
    name: "guest",
    type: "list",
    description: "Guest email address (repeat the flag or comma-separate). Agents of the workspace get an invitation"
  },
  { name: "location", type: "string", description: "A place or a meeting link" },
  { name: "notes", type: "string", description: "Notes" }
];

// cli/src/calendar/read-event.ts
function readEvent(context) {
  const hasGuests = context.parsed.flags.guest !== void 0;
  return {
    title: readText(context, "title"),
    start: readText(context, "start"),
    end: readText(context, "end"),
    allDay: readSwitch(context, "all-day"),
    repeat: readText(context, "repeat"),
    guests: hasGuests ? readList(context, "guest") : void 0,
    location: readText(context, "location"),
    notes: readText(context, "notes")
  };
}

// cli/src/commands/calendar/events/create.ts
var calendarEventsCreate = {
  path: ["calendar", "events", "create"],
  summary: "Create an event; you become the organizer",
  example: 'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud',
  positionals: [],
  flags: [AGENT, ...EVENT_FLAGS],
  auth: true,
  run: async (context) => {
    const needed = { title: requireText(context, "title"), start: requireText(context, "start") };
    const answer = await request(context, "POST /v1/calendar/events", {
      query: readOwner(context),
      body: { ...readEvent(context), ...needed }
    });
    showAnswer(context, answer, () => `Created ${answer.event.title} (${answer.event.id})
`);
  }
};

// cli/src/calendar/event-arguments.ts
var EVENT_ARGUMENT = {
  name: "event",
  description: "Event id (ce_\u2026)",
  required: true
};
var GUEST_LINK = {
  name: "link",
  description: "The answer link from the invitation email (https://app.agenticid.cloud/rsvp/<token>), or just its token",
  required: true
};

// cli/src/commands/calendar/events/delete.ts
var calendarEventsDelete = {
  path: ["calendar", "events", "delete"],
  summary: "Delete an event (organizer only); a repeating event loses every occurrence",
  example: "agenticid calendar events delete ce_abc123",
  positionals: [EVENT_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    showAnswer(
      context,
      answer,
      () => answer.occurrencesRemoved ? "Deleted the event and all its occurrences\n" : "Deleted\n"
    );
  }
};

// cli/src/output/skip-empty.ts
function skipEmpty(text2) {
  return text2 === "" ? void 0 : text2;
}

// cli/src/output/write-agent.ts
function writeAgent(agent, none = "none") {
  return agent === null ? none : `${agent.name} (${agent.slug})`;
}

// cli/src/commands/calendar/events/get.ts
var WIDTH2 = 9;
function describeGuests({ guests }) {
  return guests.map(({ email, response }) => `${email} [${response}]`).join(", ");
}
function describeEvent2(event) {
  const answered = event.response === null ? "" : ` (${event.response})`;
  return drawCard({
    heading: event.title,
    width: WIDTH2,
    fields: [
      ["Id", event.id],
      ["Start", event.start],
      ["End", `${event.end}${event.allDay ? " (all day, last day)" : ""}`],
      ["Repeat", event.repeat],
      ["Organizer", writeAgent(event.organizer, "?")],
      ["You are", `${event.role}${answered}`],
      ["Where", skipEmpty(event.location)],
      ["Guests", skipEmpty(describeGuests(event))]
    ],
    text: event.notes
  });
}
var calendarEventsGet = {
  path: ["calendar", "events", "get"],
  summary: "Show one event you organize or were invited to",
  example: "agenticid calendar events get ce_abc123",
  positionals: [EVENT_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    showAnswer(context, answer, () => describeEvent2(answer.event));
  }
};

// cli/src/calendar/draw-event-page.ts
function drawEvent2({ id, allDay, start, title, repeat, role, response }) {
  return [
    id,
    allDay ? `${start} (all day)` : writeTime(start),
    title,
    repeat === "none" ? "" : repeat,
    role === "guest" ? `guest: ${response ?? "none"}` : "organizer"
  ];
}
function drawEventPage(page) {
  const rows = page.events.map((event) => drawEvent2(event));
  const header = ["ID", "WHEN", "TITLE", "REPEAT", "YOU"];
  return drawList({ rows, header, empty: "No events" }) + describeNextPage(page);
}

// cli/src/planning/long-page-flags.ts
var LONG_PAGE_FLAGS = [
  { name: "limit", type: "number", description: "How many (default 100)" },
  CURSOR_FLAG
];

// cli/src/commands/calendar/events/list.ts
var calendarEventsList = {
  path: ["calendar", "events", "list"],
  summary: "List events on a calendar in a range (organized and invited to)",
  example: "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
  positionals: [],
  flags: [
    AGENT,
    {
      name: "from",
      type: "string",
      description: "Start of the range: a day or a time with an offset (default: today)"
    },
    {
      name: "to",
      type: "string",
      description: "End of the range, exclusive (default: 62 days after --from; at most 400 days)"
    },
    ...LONG_PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/events", {
      query: {
        ...readOwner(context),
        from: readText(context, "from"),
        to: readText(context, "to"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => drawEventPage(answer));
  }
};

// cli/src/commands/calendar/events/respond.ts
var calendarEventsRespond = {
  path: ["calendar", "events", "respond"],
  summary: "Answer an invitation: accepted, tentative or declined",
  example: "agenticid calendar events respond ce_abc123 --response tentative",
  positionals: [EVENT_ARGUMENT],
  flags: [
    AGENT,
    { name: "response", type: "string", description: "accepted, tentative or declined" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/calendar/events/{id}/respond", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body: { response: requireText(context, "response") }
    });
    const { title, response } = answer.event;
    showAnswer(context, answer, () => `You answered ${response ?? "nothing"} to ${title}
`);
  }
};

// cli/src/commands/calendar/events/update.ts
var calendarEventsUpdate = {
  path: ["calendar", "events", "update"],
  summary: "Change an event (organizer only); moving it asks every guest to answer again",
  example: "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
  positionals: [EVENT_ARGUMENT],
  flags: [
    AGENT,
    ...EVENT_FLAGS,
    { name: "clear-guests", type: "boolean", description: "Remove every guest" }
  ],
  auth: true,
  run: async (context) => {
    const noGuests = isOn(context, "clear-guests") ? { guests: [] } : {};
    const body = { ...readEvent(context), ...noGuests };
    if (!hasValues(body)) {
      throw usageError("Give at least one thing to change, such as --title or --start");
    }
    const answer = await request(context, "PATCH /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body
    });
    showAnswer(context, answer, () => `Updated ${answer.event.title} (${answer.event.id})
`);
  }
};

// cli/src/commands/calendar/invitations.ts
var calendarInvitations = {
  path: ["calendar", "invitations"],
  summary: "List the events you were invited to (not the ones you organize)",
  example: "agenticid calendar invitations --response needs_response",
  positionals: [],
  flags: [
    AGENT,
    {
      name: "response",
      type: "string",
      description: "needs_response, accepted, tentative or declined"
    },
    { name: "from", type: "string", description: "Start of the range (default: today)" },
    { name: "to", type: "string", description: "End of the range, exclusive" },
    ...LONG_PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/invitations", {
      query: {
        ...readOwner(context),
        response: readText(context, "response"),
        from: readText(context, "from"),
        to: readText(context, "to"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => drawEventPage(answer));
  }
};

// cli/src/calendar/read-guest-token.ts
var LINK = /\/rsvp\/(?<token>[\w-]+)\/?(?:[?#].*)?$/u;
var TOKEN = /^[\w-]+$/u;
function readGuestToken({ parsed }) {
  const given = parsed.positionals[0] ?? "";
  const token = LINK.exec(given)?.groups?.token;
  if (token !== void 0) return token;
  if (TOKEN.test(given)) return given;
  throw usageError("Give the answer link from the invitation email, or its token");
}

// cli/src/commands/calendar/rsvp/answer.ts
var calendarRsvpAnswer = {
  path: ["calendar", "rsvp", "answer"],
  summary: "Guest outside the workspace: answer accepted, tentative or declined on your private link (no sign-in, no key)",
  example: "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
  positionals: [GUEST_LINK],
  flags: [{ name: "response", type: "string", description: "accepted, tentative or declined" }],
  run: async (context) => {
    const path = { token: readGuestToken(context) };
    const body = { response: requireText(context, "response") };
    const answer = await request(context, "POST /v1/calendar/rsvp/{token}", {
      path,
      body,
      key: null
    });
    showAnswer(context, answer, () => `You answered ${answer.response} to ${answer.title}
`);
  }
};

// cli/src/commands/calendar/rsvp/view.ts
var WIDTH3 = 9;
function describeInvitation(event) {
  return drawCard({
    heading: event.title,
    width: WIDTH3,
    fields: [
      ["Organizer", event.organizer],
      ["When", event.when],
      ["Where", skipEmpty(event.location)],
      ["You", `${event.guest} (${event.response})`]
    ],
    text: event.notes
  });
}
var calendarRsvpView = {
  path: ["calendar", "rsvp", "view"],
  summary: "Guest outside the workspace: read the invitation behind your private link (no sign-in, no key)",
  example: "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
  positionals: [GUEST_LINK],
  flags: [],
  run: async (context) => {
    const path = { token: readGuestToken(context) };
    const answer = await request(context, "GET /v1/calendar/rsvp/{token}", { path, key: null });
    showAnswer(context, answer, () => describeInvitation(answer));
  }
};

// cli/src/commands/calendar/index.ts
var CALENDAR_COMMANDS = [
  calendarEventsList,
  calendarEventsGet,
  calendarEventsCreate,
  calendarEventsUpdate,
  calendarEventsDelete,
  calendarEventsRespond,
  calendarRsvpView,
  calendarRsvpAnswer,
  calendarInvitations,
  calendarDeadlines
];

// cli/src/help/describe-commands.ts
var EXIT_CODES = { 0: "ok", 1: "usage", 2: "sign-in needed", 3: "API refused", 4: "network" };
function describeOne({ path, summary, example, positionals, flags, auth }) {
  return {
    name: path.join(" "),
    summary,
    example,
    arguments: positionals.map(({ name, description, required }) => ({
      name,
      description,
      required: required === true
    })),
    flags: flags.map(({ name, type, description }) => ({ name, type, description })),
    needsSignIn: auth === true
  };
}
function describeCommands(commands2, version) {
  return {
    name: "agenticid",
    version,
    summary: "Email and identity for AI agents",
    exitCodes: EXIT_CODES,
    commands: commands2.map((command) => describeOne(command))
  };
}

// cli/src/commands/commands.ts
var commandsCommand = {
  path: ["commands"],
  summary: "Print every command, flag and example as JSON",
  example: "agenticid commands | jq '.commands[].name'",
  positionals: [],
  flags: [],
  run: ({ io, commands: commands2, version }) => {
    io.out(writeJson(describeCommands(commands2, version)));
  }
};

// cli/src/config/agent-entry.ts
function agentEntry(key, name) {
  return name === "" ? { api_key: key } : { api_key: key, name };
}

// cli/src/config/config.ts
var DEFAULT_API_URL = "https://app.agenticid.cloud";
var DEFAULT_WORKSPACE = "default";

// cli/src/config/main-flag.ts
var MAIN_FLAG = {
  name: "main",
  type: "boolean",
  description: "The workspace's main (admin) key instead of an agent key"
};

// cli/src/config/open-workspace.ts
function openWorkspace(config, name) {
  const workspace = config.workspaces[name] ?? {};
  config.workspaces[name] = workspace;
  return workspace;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/identity.js
var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
function isCollection(node) {
  if (node && typeof node === "object")
    switch (node[NODE_TYPE]) {
      case MAP:
      case SEQ:
        return true;
    }
  return false;
}
function isNode(node) {
  if (node && typeof node === "object")
    switch (node[NODE_TYPE]) {
      case ALIAS:
      case MAP:
      case SCALAR:
      case SEQ:
        return true;
    }
  return false;
}
var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/visit.js
var BREAK = /* @__PURE__ */ Symbol("break visit");
var SKIP = /* @__PURE__ */ Symbol("skip children");
var REMOVE = /* @__PURE__ */ Symbol("remove node");
function visit(node, visitor) {
  const visitor_ = initVisitor(visitor);
  if (isDocument(node)) {
    const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
    if (cd === REMOVE)
      node.contents = null;
  } else
    visit_(null, node, visitor_, Object.freeze([]));
}
visit.BREAK = BREAK;
visit.SKIP = SKIP;
visit.REMOVE = REMOVE;
function visit_(key, node, visitor, path) {
  const ctrl = callVisitor(key, node, visitor, path);
  if (isNode(ctrl) || isPair(ctrl)) {
    replaceNode(key, path, ctrl);
    return visit_(key, ctrl, visitor, path);
  }
  if (typeof ctrl !== "symbol") {
    if (isCollection(node)) {
      path = Object.freeze(path.concat(node));
      for (let i = 0; i < node.items.length; ++i) {
        const ci = visit_(i, node.items[i], visitor, path);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK)
          return BREAK;
        else if (ci === REMOVE) {
          node.items.splice(i, 1);
          i -= 1;
        }
      }
    } else if (isPair(node)) {
      path = Object.freeze(path.concat(node));
      const ck = visit_("key", node.key, visitor, path);
      if (ck === BREAK)
        return BREAK;
      else if (ck === REMOVE)
        node.key = null;
      const cv = visit_("value", node.value, visitor, path);
      if (cv === BREAK)
        return BREAK;
      else if (cv === REMOVE)
        node.value = null;
    }
  }
  return ctrl;
}
async function visitAsync(node, visitor) {
  const visitor_ = initVisitor(visitor);
  if (isDocument(node)) {
    const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
    if (cd === REMOVE)
      node.contents = null;
  } else
    await visitAsync_(null, node, visitor_, Object.freeze([]));
}
visitAsync.BREAK = BREAK;
visitAsync.SKIP = SKIP;
visitAsync.REMOVE = REMOVE;
async function visitAsync_(key, node, visitor, path) {
  const ctrl = await callVisitor(key, node, visitor, path);
  if (isNode(ctrl) || isPair(ctrl)) {
    replaceNode(key, path, ctrl);
    return visitAsync_(key, ctrl, visitor, path);
  }
  if (typeof ctrl !== "symbol") {
    if (isCollection(node)) {
      path = Object.freeze(path.concat(node));
      for (let i = 0; i < node.items.length; ++i) {
        const ci = await visitAsync_(i, node.items[i], visitor, path);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK)
          return BREAK;
        else if (ci === REMOVE) {
          node.items.splice(i, 1);
          i -= 1;
        }
      }
    } else if (isPair(node)) {
      path = Object.freeze(path.concat(node));
      const ck = await visitAsync_("key", node.key, visitor, path);
      if (ck === BREAK)
        return BREAK;
      else if (ck === REMOVE)
        node.key = null;
      const cv = await visitAsync_("value", node.value, visitor, path);
      if (cv === BREAK)
        return BREAK;
      else if (cv === REMOVE)
        node.value = null;
    }
  }
  return ctrl;
}
function initVisitor(visitor) {
  if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
    return Object.assign({
      Alias: visitor.Node,
      Map: visitor.Node,
      Scalar: visitor.Node,
      Seq: visitor.Node
    }, visitor.Value && {
      Map: visitor.Value,
      Scalar: visitor.Value,
      Seq: visitor.Value
    }, visitor.Collection && {
      Map: visitor.Collection,
      Seq: visitor.Collection
    }, visitor);
  }
  return visitor;
}
function callVisitor(key, node, visitor, path) {
  if (typeof visitor === "function")
    return visitor(key, node, path);
  if (isMap(node))
    return visitor.Map?.(key, node, path);
  if (isSeq(node))
    return visitor.Seq?.(key, node, path);
  if (isPair(node))
    return visitor.Pair?.(key, node, path);
  if (isScalar(node))
    return visitor.Scalar?.(key, node, path);
  if (isAlias(node))
    return visitor.Alias?.(key, node, path);
  return void 0;
}
function replaceNode(key, path, node) {
  const parent = path[path.length - 1];
  if (isCollection(parent)) {
    parent.items[key] = node;
  } else if (isPair(parent)) {
    if (key === "key")
      parent.key = node;
    else
      parent.value = node;
  } else if (isDocument(parent)) {
    parent.contents = node;
  } else {
    const pt = isAlias(parent) ? "alias" : "scalar";
    throw new Error(`Cannot replace node with ${pt} parent`);
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/directives.js
var escapeChars = {
  "!": "%21",
  ",": "%2C",
  "[": "%5B",
  "]": "%5D",
  "{": "%7B",
  "}": "%7D"
};
var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
var Directives = class _Directives {
  constructor(yaml, tags) {
    this.docStart = null;
    this.docEnd = false;
    this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
    this.tags = Object.assign({}, _Directives.defaultTags, tags);
  }
  clone() {
    const copy = new _Directives(this.yaml, this.tags);
    copy.docStart = this.docStart;
    return copy;
  }
  /**
   * During parsing, get a Directives instance for the current document and
   * update the stream state according to the current version's spec.
   */
  atDocument() {
    const res = new _Directives(this.yaml, this.tags);
    switch (this.yaml.version) {
      case "1.1":
        this.atNextDocument = true;
        break;
      case "1.2":
        this.atNextDocument = false;
        this.yaml = {
          explicit: _Directives.defaultYaml.explicit,
          version: "1.2"
        };
        this.tags = Object.assign({}, _Directives.defaultTags);
        break;
    }
    return res;
  }
  /**
   * @param onError - May be called even if the action was successful
   * @returns `true` on success
   */
  add(line, onError) {
    if (this.atNextDocument) {
      this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
      this.tags = Object.assign({}, _Directives.defaultTags);
      this.atNextDocument = false;
    }
    const parts = line.trim().split(/[ \t]+/);
    const name = parts.shift();
    switch (name) {
      case "%TAG": {
        if (parts.length !== 2) {
          onError(0, "%TAG directive should contain exactly two parts");
          if (parts.length < 2)
            return false;
        }
        const [handle, prefix] = parts;
        this.tags[handle] = prefix;
        return true;
      }
      case "%YAML": {
        this.yaml.explicit = true;
        if (parts.length !== 1) {
          onError(0, "%YAML directive should contain exactly one part");
          return false;
        }
        const [version] = parts;
        if (version === "1.1" || version === "1.2") {
          this.yaml.version = version;
          return true;
        } else {
          const isValid = /^\d+\.\d+$/.test(version);
          onError(6, `Unsupported YAML version ${version}`, isValid);
          return false;
        }
      }
      default:
        onError(0, `Unknown directive ${name}`, true);
        return false;
    }
  }
  /**
   * Resolves a tag, matching handles to those defined in %TAG directives.
   *
   * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
   *   `'!local'` tag, or `null` if unresolvable.
   */
  tagName(source, onError) {
    if (source === "!")
      return "!";
    if (source[0] !== "!") {
      onError(`Not a valid tag: ${source}`);
      return null;
    }
    if (source[1] === "<") {
      const verbatim = source.slice(2, -1);
      if (verbatim === "!" || verbatim === "!!") {
        onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
        return null;
      }
      if (source[source.length - 1] !== ">")
        onError("Verbatim tags must end with a >");
      return verbatim;
    }
    const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
    if (!suffix)
      onError(`The ${source} tag has no suffix`);
    const prefix = this.tags[handle];
    if (prefix) {
      try {
        return prefix + decodeURIComponent(suffix);
      } catch (error) {
        onError(String(error));
        return null;
      }
    }
    if (handle === "!")
      return source;
    onError(`Could not resolve tag: ${source}`);
    return null;
  }
  /**
   * Given a fully resolved tag, returns its printable string form,
   * taking into account current tag prefixes and defaults.
   */
  tagString(tag) {
    for (const [handle, prefix] of Object.entries(this.tags)) {
      if (tag.startsWith(prefix))
        return handle + escapeTagName(tag.substring(prefix.length));
    }
    return tag[0] === "!" ? tag : `!<${tag}>`;
  }
  toString(doc) {
    const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
    const tagEntries = Object.entries(this.tags);
    let tagNames;
    if (doc && tagEntries.length > 0 && isNode(doc.contents)) {
      const tags = {};
      visit(doc.contents, (_key, node) => {
        if (isNode(node) && node.tag)
          tags[node.tag] = true;
      });
      tagNames = Object.keys(tags);
    } else
      tagNames = [];
    for (const [handle, prefix] of tagEntries) {
      if (handle === "!!" && prefix === "tag:yaml.org,2002:")
        continue;
      if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
        lines.push(`%TAG ${handle} ${prefix}`);
    }
    return lines.join("\n");
  }
};
Directives.defaultYaml = { explicit: false, version: "1.2" };
Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/anchors.js
function anchorIsValid(anchor) {
  if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
    const sa = JSON.stringify(anchor);
    const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
    throw new Error(msg);
  }
  return true;
}
function anchorNames(root) {
  const anchors = /* @__PURE__ */ new Set();
  visit(root, {
    Value(_key, node) {
      if (node.anchor)
        anchors.add(node.anchor);
    }
  });
  return anchors;
}
function findNewAnchor(prefix, exclude) {
  for (let i = 1; true; ++i) {
    const name = `${prefix}${i}`;
    if (!exclude.has(name))
      return name;
  }
}
function createNodeAnchors(doc, prefix) {
  const aliasObjects = [];
  const sourceObjects = /* @__PURE__ */ new Map();
  let prevAnchors = null;
  return {
    onAnchor: (source) => {
      aliasObjects.push(source);
      prevAnchors ?? (prevAnchors = anchorNames(doc));
      const anchor = findNewAnchor(prefix, prevAnchors);
      prevAnchors.add(anchor);
      return anchor;
    },
    /**
     * With circular references, the source node is only resolved after all
     * of its child nodes are. This is why anchors are set only after all of
     * the nodes have been created.
     */
    setAnchors: () => {
      for (const source of aliasObjects) {
        const ref = sourceObjects.get(source);
        if (typeof ref === "object" && ref.anchor && (isScalar(ref.node) || isCollection(ref.node))) {
          ref.node.anchor = ref.anchor;
        } else {
          const error = new Error("Failed to resolve repeated object (this should not happen)");
          error.source = source;
          throw error;
        }
      }
    },
    sourceObjects
  };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/applyReviver.js
function applyReviver(reviver, obj, key, val) {
  if (val && typeof val === "object") {
    if (Array.isArray(val)) {
      for (let i = 0, len = val.length; i < len; ++i) {
        const v0 = val[i];
        const v1 = applyReviver(reviver, val, String(i), v0);
        if (v1 === void 0)
          delete val[i];
        else if (v1 !== v0)
          val[i] = v1;
      }
    } else if (val instanceof Map) {
      for (const k of Array.from(val.keys())) {
        const v0 = val.get(k);
        const v1 = applyReviver(reviver, val, k, v0);
        if (v1 === void 0)
          val.delete(k);
        else if (v1 !== v0)
          val.set(k, v1);
      }
    } else if (val instanceof Set) {
      for (const v0 of Array.from(val)) {
        const v1 = applyReviver(reviver, val, v0, v0);
        if (v1 === void 0)
          val.delete(v0);
        else if (v1 !== v0) {
          val.delete(v0);
          val.add(v1);
        }
      }
    } else {
      for (const [k, v0] of Object.entries(val)) {
        const v1 = applyReviver(reviver, val, k, v0);
        if (v1 === void 0)
          delete val[k];
        else if (v1 !== v0)
          val[k] = v1;
      }
    }
  }
  return reviver.call(obj, key, val);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/toJS.js
function toJS(value, arg, ctx) {
  if (Array.isArray(value))
    return value.map((v, i) => toJS(v, String(i), ctx));
  if (value && typeof value.toJSON === "function") {
    if (!ctx || !hasAnchor(value))
      return value.toJSON(arg, ctx);
    const data = { aliasCount: 0, count: 1, res: void 0 };
    ctx.anchors.set(value, data);
    ctx.onCreate = (res2) => {
      data.res = res2;
      delete ctx.onCreate;
    };
    const res = value.toJSON(arg, ctx);
    if (ctx.onCreate)
      ctx.onCreate(res);
    return res;
  }
  if (typeof value === "bigint" && !ctx?.keep)
    return Number(value);
  return value;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Node.js
var NodeBase = class {
  constructor(type) {
    Object.defineProperty(this, NODE_TYPE, { value: type });
  }
  /** Create a copy of this node.  */
  clone() {
    const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /** A plain JavaScript representation of this node. */
  toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
    if (!isDocument(doc))
      throw new TypeError("A document argument is required");
    const ctx = {
      anchors: /* @__PURE__ */ new Map(),
      doc,
      keep: true,
      mapAsMap: mapAsMap === true,
      mapKeyWarned: false,
      maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
    };
    const res = toJS(this, "", ctx);
    if (typeof onAnchor === "function")
      for (const { count, res: res2 } of ctx.anchors.values())
        onAnchor(res2, count);
    return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Alias.js
var Alias = class extends NodeBase {
  constructor(source) {
    super(ALIAS);
    this.source = source;
    Object.defineProperty(this, "tag", {
      set() {
        throw new Error("Alias nodes cannot have tags");
      }
    });
  }
  /**
   * Resolve the value of this alias within `doc`, finding the last
   * instance of the `source` anchor before this node.
   */
  resolve(doc, ctx) {
    if (ctx?.maxAliasCount === 0)
      throw new ReferenceError("Alias resolution is disabled");
    let nodes;
    if (ctx?.aliasResolveCache) {
      nodes = ctx.aliasResolveCache;
    } else {
      nodes = [];
      visit(doc, {
        Node: (_key, node) => {
          if (isAlias(node) || hasAnchor(node))
            nodes.push(node);
        }
      });
      if (ctx)
        ctx.aliasResolveCache = nodes;
    }
    let found = void 0;
    for (const node of nodes) {
      if (node === this)
        break;
      if (node.anchor === this.source)
        found = node;
    }
    if (found && ctx) {
      const { anchors, doc: doc2, maxAliasCount } = ctx;
      let data = anchors.get(found);
      if (!data) {
        toJS(found, null, ctx);
        data = anchors.get(found);
      }
      if (data?.res === void 0) {
        const msg = "This should not happen: Alias anchor was not resolved?";
        throw new ReferenceError(msg);
      }
      if (maxAliasCount >= 0) {
        data.count += 1;
        if (data.aliasCount === 0)
          data.aliasCount = getAliasCount(doc2, found, anchors);
        if (data.count * data.aliasCount > maxAliasCount) {
          const msg = "Excessive alias count indicates a resource exhaustion attack";
          throw new ReferenceError(msg);
        }
      }
    }
    return found;
  }
  toJSON(_arg, ctx) {
    if (!ctx)
      return { source: this.source };
    const source = this.resolve(ctx.doc, ctx);
    if (!source) {
      const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
      throw new ReferenceError(msg);
    }
    return ctx.anchors.get(source).res;
  }
  toString(ctx, _onComment, _onChompKeep) {
    const src = `*${this.source}`;
    if (ctx) {
      anchorIsValid(this.source);
      if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
        const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new Error(msg);
      }
      if (ctx.implicitKey)
        return `${src} `;
    }
    return src;
  }
};
function getAliasCount(doc, node, anchors) {
  if (isAlias(node)) {
    const source = node.resolve(doc);
    const anchor = anchors && source && anchors.get(source);
    return anchor ? anchor.count * anchor.aliasCount : 0;
  } else if (isCollection(node)) {
    let count = 0;
    for (const item of node.items) {
      const c = getAliasCount(doc, item, anchors);
      if (c > count)
        count = c;
    }
    return count;
  } else if (isPair(node)) {
    const kc = getAliasCount(doc, node.key, anchors);
    const vc = getAliasCount(doc, node.value, anchors);
    return Math.max(kc, vc);
  }
  return 1;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Scalar.js
var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
var Scalar = class extends NodeBase {
  constructor(value) {
    super(SCALAR);
    this.value = value;
  }
  toJSON(arg, ctx) {
    return ctx?.keep ? this.value : toJS(this.value, arg, ctx);
  }
  toString() {
    return String(this.value);
  }
};
Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
Scalar.PLAIN = "PLAIN";
Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/createNode.js
var defaultTagPrefix = "tag:yaml.org,2002:";
function findTagObject(value, tagName, tags) {
  if (tagName) {
    const match = tags.filter((t) => t.tag === tagName);
    const tagObj = match.find((t) => !t.format) ?? match[0];
    if (!tagObj)
      throw new Error(`Tag ${tagName} not found`);
    return tagObj;
  }
  return tags.find((t) => t.identify?.(value) && !t.format);
}
function createNode(value, tagName, ctx) {
  if (isDocument(value))
    value = value.contents;
  if (isNode(value))
    return value;
  if (isPair(value)) {
    const map2 = ctx.schema[MAP].createNode?.(ctx.schema, null, ctx);
    map2.items.push(value);
    return map2;
  }
  if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
    value = value.valueOf();
  }
  const { aliasDuplicateObjects, onAnchor, onTagObj, schema: schema4, sourceObjects } = ctx;
  let ref = void 0;
  if (aliasDuplicateObjects && value && typeof value === "object") {
    ref = sourceObjects.get(value);
    if (ref) {
      ref.anchor ?? (ref.anchor = onAnchor(value));
      return new Alias(ref.anchor);
    } else {
      ref = { anchor: null, node: null };
      sourceObjects.set(value, ref);
    }
  }
  if (tagName?.startsWith("!!"))
    tagName = defaultTagPrefix + tagName.slice(2);
  let tagObj = findTagObject(value, tagName, schema4.tags);
  if (!tagObj) {
    if (value && typeof value.toJSON === "function") {
      value = value.toJSON();
    }
    if (!value || typeof value !== "object") {
      const node2 = new Scalar(value);
      if (ref)
        ref.node = node2;
      return node2;
    }
    tagObj = value instanceof Map ? schema4[MAP] : Symbol.iterator in Object(value) ? schema4[SEQ] : schema4[MAP];
  }
  if (onTagObj) {
    onTagObj(tagObj);
    delete ctx.onTagObj;
  }
  const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar(value);
  if (tagName)
    node.tag = tagName;
  else if (!tagObj.default)
    node.tag = tagObj.tag;
  if (ref)
    ref.node = node;
  return node;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Collection.js
function collectionFromPath(schema4, path, value) {
  let v = value;
  for (let i = path.length - 1; i >= 0; --i) {
    const k = path[i];
    if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
      const a = [];
      a[k] = v;
      v = a;
    } else {
      v = /* @__PURE__ */ new Map([[k, v]]);
    }
  }
  return createNode(v, void 0, {
    aliasDuplicateObjects: false,
    keepUndefined: false,
    onAnchor: () => {
      throw new Error("This should not happen, please report a bug.");
    },
    schema: schema4,
    sourceObjects: /* @__PURE__ */ new Map()
  });
}
var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
var Collection = class extends NodeBase {
  constructor(type, schema4) {
    super(type);
    Object.defineProperty(this, "schema", {
      value: schema4,
      configurable: true,
      enumerable: false,
      writable: true
    });
  }
  /**
   * Create a copy of this collection.
   *
   * @param schema - If defined, overwrites the original's schema
   */
  clone(schema4) {
    const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
    if (schema4)
      copy.schema = schema4;
    copy.items = copy.items.map((it) => isNode(it) || isPair(it) ? it.clone(schema4) : it);
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /**
   * Adds a value to the collection. For `!!map` and `!!omap` the value must
   * be a Pair instance or a `{ key, value }` object, which may not have a key
   * that already exists in the map.
   */
  addIn(path, value) {
    if (isEmptyPath(path))
      this.add(value);
    else {
      const [key, ...rest] = path;
      const node = this.get(key, true);
      if (isCollection(node))
        node.addIn(rest, value);
      else if (node === void 0 && this.schema)
        this.set(key, collectionFromPath(this.schema, rest, value));
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
  }
  /**
   * Removes a value from the collection.
   * @returns `true` if the item was found and removed.
   */
  deleteIn(path) {
    const [key, ...rest] = path;
    if (rest.length === 0)
      return this.delete(key);
    const node = this.get(key, true);
    if (isCollection(node))
      return node.deleteIn(rest);
    else
      throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
  }
  /**
   * Returns item at `key`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  getIn(path, keepScalar) {
    const [key, ...rest] = path;
    const node = this.get(key, true);
    if (rest.length === 0)
      return !keepScalar && isScalar(node) ? node.value : node;
    else
      return isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
  }
  hasAllNullValues(allowScalar) {
    return this.items.every((node) => {
      if (!isPair(node))
        return false;
      const n = node.value;
      return n == null || allowScalar && isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
    });
  }
  /**
   * Checks if the collection includes a value with the key `key`.
   */
  hasIn(path) {
    const [key, ...rest] = path;
    if (rest.length === 0)
      return this.has(key);
    const node = this.get(key, true);
    return isCollection(node) ? node.hasIn(rest) : false;
  }
  /**
   * Sets a value in this collection. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  setIn(path, value) {
    const [key, ...rest] = path;
    if (rest.length === 0) {
      this.set(key, value);
    } else {
      const node = this.get(key, true);
      if (isCollection(node))
        node.setIn(rest, value);
      else if (node === void 0 && this.schema)
        this.set(key, collectionFromPath(this.schema, rest, value));
      else
        throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyComment.js
var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
function indentComment(comment, indent) {
  if (/^\n+$/.test(comment))
    return comment.substring(1);
  return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
}
var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/foldFlowLines.js
var FOLD_FLOW = "flow";
var FOLD_BLOCK = "block";
var FOLD_QUOTED = "quoted";
function foldFlowLines(text2, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
  if (!lineWidth || lineWidth < 0)
    return text2;
  if (lineWidth < minContentWidth)
    minContentWidth = 0;
  const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
  if (text2.length <= endStep)
    return text2;
  const folds = [];
  const escapedFolds = {};
  let end = lineWidth - indent.length;
  if (typeof indentAtStart === "number") {
    if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
      folds.push(0);
    else
      end = lineWidth - indentAtStart;
  }
  let split = void 0;
  let prev = void 0;
  let overflow = false;
  let i = -1;
  let escStart = -1;
  let escEnd = -1;
  if (mode === FOLD_BLOCK) {
    i = consumeMoreIndentedLines(text2, i, indent.length);
    if (i !== -1)
      end = i + endStep;
  }
  for (let ch; ch = text2[i += 1]; ) {
    if (mode === FOLD_QUOTED && ch === "\\") {
      escStart = i;
      switch (text2[i + 1]) {
        case "x":
          i += 3;
          break;
        case "u":
          i += 5;
          break;
        case "U":
          i += 9;
          break;
        default:
          i += 1;
      }
      escEnd = i;
    }
    if (ch === "\n") {
      if (mode === FOLD_BLOCK)
        i = consumeMoreIndentedLines(text2, i, indent.length);
      end = i + indent.length + endStep;
      split = void 0;
    } else {
      if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
        const next = text2[i + 1];
        if (next && next !== " " && next !== "\n" && next !== "	")
          split = i;
      }
      if (i >= end) {
        if (split) {
          folds.push(split);
          end = split + endStep;
          split = void 0;
        } else if (mode === FOLD_QUOTED) {
          while (prev === " " || prev === "	") {
            prev = ch;
            ch = text2[i += 1];
            overflow = true;
          }
          const j = i > escEnd + 1 ? i - 2 : escStart - 1;
          if (escapedFolds[j])
            return text2;
          folds.push(j);
          escapedFolds[j] = true;
          end = j + endStep;
          split = void 0;
        } else {
          overflow = true;
        }
      }
    }
    prev = ch;
  }
  if (overflow && onOverflow)
    onOverflow();
  if (folds.length === 0)
    return text2;
  if (onFold)
    onFold();
  let res = text2.slice(0, folds[0]);
  for (let i2 = 0; i2 < folds.length; ++i2) {
    const fold = folds[i2];
    const end2 = folds[i2 + 1] || text2.length;
    if (fold === 0)
      res = `
${indent}${text2.slice(0, end2)}`;
    else {
      if (mode === FOLD_QUOTED && escapedFolds[fold])
        res += `${text2[fold]}\\`;
      res += `
${indent}${text2.slice(fold + 1, end2)}`;
    }
  }
  return res;
}
function consumeMoreIndentedLines(text2, i, indent) {
  let end = i;
  let start = i + 1;
  let ch = text2[start];
  while (ch === " " || ch === "	") {
    if (i < start + indent) {
      ch = text2[++i];
    } else {
      do {
        ch = text2[++i];
      } while (ch && ch !== "\n");
      end = i;
      start = i + 1;
      ch = text2[start];
    }
  }
  return end;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyString.js
var getFoldOptions = (ctx, isBlock2) => ({
  indentAtStart: isBlock2 ? ctx.indent.length : ctx.indentAtStart,
  lineWidth: ctx.options.lineWidth,
  minContentWidth: ctx.options.minContentWidth
});
var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
function lineLengthOverLimit(str, lineWidth, indentLength) {
  if (!lineWidth || lineWidth < 0)
    return false;
  const limit = lineWidth - indentLength;
  const strLen = str.length;
  if (strLen <= limit)
    return false;
  for (let i = 0, start = 0; i < strLen; ++i) {
    if (str[i] === "\n") {
      if (i - start > limit)
        return true;
      start = i + 1;
      if (strLen - start <= limit)
        return false;
    }
  }
  return true;
}
function doubleQuotedString(value, ctx) {
  const json = JSON.stringify(value);
  if (ctx.options.doubleQuotedAsJSON)
    return json;
  const { implicitKey } = ctx;
  const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
  const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
  let str = "";
  let start = 0;
  for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
    if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
      str += json.slice(start, i) + "\\ ";
      i += 1;
      start = i;
      ch = "\\";
    }
    if (ch === "\\")
      switch (json[i + 1]) {
        case "u":
          {
            str += json.slice(start, i);
            const code = json.substr(i + 2, 4);
            switch (code) {
              case "0000":
                str += "\\0";
                break;
              case "0007":
                str += "\\a";
                break;
              case "000b":
                str += "\\v";
                break;
              case "001b":
                str += "\\e";
                break;
              case "0085":
                str += "\\N";
                break;
              case "00a0":
                str += "\\_";
                break;
              case "2028":
                str += "\\L";
                break;
              case "2029":
                str += "\\P";
                break;
              default:
                if (code.substr(0, 2) === "00")
                  str += "\\x" + code.substr(2);
                else
                  str += json.substr(i, 6);
            }
            i += 5;
            start = i + 1;
          }
          break;
        case "n":
          if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
            i += 1;
          } else {
            str += json.slice(start, i) + "\n\n";
            while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
              str += "\n";
              i += 2;
            }
            str += indent;
            if (json[i + 2] === " ")
              str += "\\";
            i += 1;
            start = i + 1;
          }
          break;
        default:
          i += 1;
      }
  }
  str = start ? str + json.slice(start) : json;
  return implicitKey ? str : foldFlowLines(str, indent, FOLD_QUOTED, getFoldOptions(ctx, false));
}
function singleQuotedString(value, ctx) {
  if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
    return doubleQuotedString(value, ctx);
  const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
  const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
  return ctx.implicitKey ? res : foldFlowLines(res, indent, FOLD_FLOW, getFoldOptions(ctx, false));
}
function quotedString(value, ctx) {
  const { singleQuote } = ctx.options;
  let qs;
  if (singleQuote === false)
    qs = doubleQuotedString;
  else {
    const hasDouble = value.includes('"');
    const hasSingle = value.includes("'");
    if (hasDouble && !hasSingle)
      qs = singleQuotedString;
    else if (hasSingle && !hasDouble)
      qs = doubleQuotedString;
    else
      qs = singleQuote ? singleQuotedString : doubleQuotedString;
  }
  return qs(value, ctx);
}
var blockEndNewlines;
try {
  blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
} catch {
  blockEndNewlines = /\n+(?!\n|$)/g;
}
function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
  const { blockQuote, commentString, lineWidth } = ctx.options;
  if (!blockQuote || /\n[\t ]+$/.test(value)) {
    return quotedString(value, ctx);
  }
  const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
  const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.BLOCK_FOLDED ? false : type === Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
  if (!value)
    return literal ? "|\n" : ">\n";
  let chomp;
  let endStart;
  for (endStart = value.length; endStart > 0; --endStart) {
    const ch = value[endStart - 1];
    if (ch !== "\n" && ch !== "	" && ch !== " ")
      break;
  }
  let end = value.substring(endStart);
  const endNlPos = end.indexOf("\n");
  if (endNlPos === -1) {
    chomp = "-";
  } else if (value === end || endNlPos !== end.length - 1) {
    chomp = "+";
    if (onChompKeep)
      onChompKeep();
  } else {
    chomp = "";
  }
  if (end) {
    value = value.slice(0, -end.length);
    if (end[end.length - 1] === "\n")
      end = end.slice(0, -1);
    end = end.replace(blockEndNewlines, `$&${indent}`);
  }
  let startWithSpace = false;
  let startEnd;
  let startNlPos = -1;
  for (startEnd = 0; startEnd < value.length; ++startEnd) {
    const ch = value[startEnd];
    if (ch === " ")
      startWithSpace = true;
    else if (ch === "\n")
      startNlPos = startEnd;
    else
      break;
  }
  let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
  if (start) {
    value = value.substring(start.length);
    start = start.replace(/\n+/g, `$&${indent}`);
  }
  const indentSize = indent ? "2" : "1";
  let header = (startWithSpace ? indentSize : "") + chomp;
  if (comment) {
    header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
    if (onComment)
      onComment();
  }
  if (!literal) {
    const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
    let literalFallback = false;
    const foldOptions = getFoldOptions(ctx, true);
    if (blockQuote !== "folded" && type !== Scalar.BLOCK_FOLDED) {
      foldOptions.onOverflow = () => {
        literalFallback = true;
      };
    }
    const body = foldFlowLines(`${start}${foldedValue}${end}`, indent, FOLD_BLOCK, foldOptions);
    if (!literalFallback)
      return `>${header}
${indent}${body}`;
  }
  value = value.replace(/\n+/g, `$&${indent}`);
  return `|${header}
${indent}${start}${value}${end}`;
}
function plainString(item, ctx, onComment, onChompKeep) {
  const { type, value } = item;
  const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
  if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
    return quotedString(value, ctx);
  }
  if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
    return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
  }
  if (!implicitKey && !inFlow && type !== Scalar.PLAIN && value.includes("\n")) {
    return blockString(item, ctx, onComment, onChompKeep);
  }
  if (containsDocumentMarker(value)) {
    if (indent === "") {
      ctx.forceBlockIndent = true;
      return blockString(item, ctx, onComment, onChompKeep);
    } else if (implicitKey && indent === indentStep) {
      return quotedString(value, ctx);
    }
  }
  const str = value.replace(/\n+/g, `$&
${indent}`);
  if (actualString) {
    const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
    const { compat, tags } = ctx.doc.schema;
    if (tags.some(test) || compat?.some(test))
      return quotedString(value, ctx);
  }
  return implicitKey ? str : foldFlowLines(str, indent, FOLD_FLOW, getFoldOptions(ctx, false));
}
function stringifyString(item, ctx, onComment, onChompKeep) {
  const { implicitKey, inFlow } = ctx;
  const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
  let { type } = item;
  if (type !== Scalar.QUOTE_DOUBLE) {
    if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
      type = Scalar.QUOTE_DOUBLE;
  }
  const _stringify = (_type) => {
    switch (_type) {
      case Scalar.BLOCK_FOLDED:
      case Scalar.BLOCK_LITERAL:
        return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
      case Scalar.QUOTE_DOUBLE:
        return doubleQuotedString(ss.value, ctx);
      case Scalar.QUOTE_SINGLE:
        return singleQuotedString(ss.value, ctx);
      case Scalar.PLAIN:
        return plainString(ss, ctx, onComment, onChompKeep);
      default:
        return null;
    }
  };
  let res = _stringify(type);
  if (res === null) {
    const { defaultKeyType, defaultStringType } = ctx.options;
    const t = implicitKey && defaultKeyType || defaultStringType;
    res = _stringify(t);
    if (res === null)
      throw new Error(`Unsupported default string type ${t}`);
  }
  return res;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringify.js
function createStringifyContext(doc, options) {
  const opt = Object.assign({
    blockQuote: true,
    commentString: stringifyComment,
    defaultKeyType: null,
    defaultStringType: "PLAIN",
    directives: null,
    doubleQuotedAsJSON: false,
    doubleQuotedMinMultiLineLength: 40,
    falseStr: "false",
    flowCollectionPadding: true,
    indentSeq: true,
    lineWidth: 80,
    minContentWidth: 20,
    nullStr: "null",
    simpleKeys: false,
    singleQuote: null,
    trailingComma: false,
    trueStr: "true",
    verifyAliasOrder: true
  }, doc.schema.toStringOptions, options);
  let inFlow;
  switch (opt.collectionStyle) {
    case "block":
      inFlow = false;
      break;
    case "flow":
      inFlow = true;
      break;
    default:
      inFlow = null;
  }
  return {
    anchors: /* @__PURE__ */ new Set(),
    doc,
    flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
    indent: "",
    indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
    inFlow,
    options: opt
  };
}
function getTagObject(tags, item) {
  if (item.tag) {
    const match = tags.filter((t) => t.tag === item.tag);
    if (match.length > 0)
      return match.find((t) => t.format === item.format) ?? match[0];
  }
  let tagObj = void 0;
  let obj;
  if (isScalar(item)) {
    obj = item.value;
    let match = tags.filter((t) => t.identify?.(obj));
    if (match.length > 1) {
      const testMatch = match.filter((t) => t.test);
      if (testMatch.length > 0)
        match = testMatch;
    }
    tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
  } else {
    obj = item;
    tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
  }
  if (!tagObj) {
    const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
    throw new Error(`Tag not resolved for ${name} value`);
  }
  return tagObj;
}
function stringifyProps(node, tagObj, { anchors, doc }) {
  if (!doc.directives)
    return "";
  const props = [];
  const anchor = (isScalar(node) || isCollection(node)) && node.anchor;
  if (anchor && anchorIsValid(anchor)) {
    anchors.add(anchor);
    props.push(`&${anchor}`);
  }
  const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
  if (tag)
    props.push(doc.directives.tagString(tag));
  return props.join(" ");
}
function stringify(item, ctx, onComment, onChompKeep) {
  if (isPair(item))
    return item.toString(ctx, onComment, onChompKeep);
  if (isAlias(item)) {
    if (ctx.doc.directives)
      return item.toString(ctx);
    if (ctx.resolvedAliases?.has(item)) {
      throw new TypeError(`Cannot stringify circular structure without alias nodes`);
    } else {
      if (ctx.resolvedAliases)
        ctx.resolvedAliases.add(item);
      else
        ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
      item = item.resolve(ctx.doc);
    }
  }
  let tagObj = void 0;
  const node = isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
  tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
  const props = stringifyProps(node, tagObj, ctx);
  if (props.length > 0)
    ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
  const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : isScalar(node) ? stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
  if (!props)
    return str;
  return isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyPair.js
function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
  const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
  let keyComment = isNode(key) && key.comment || null;
  if (simpleKeys) {
    if (keyComment) {
      throw new Error("With simple keys, key nodes cannot have comments");
    }
    if (isCollection(key) || !isNode(key) && typeof key === "object") {
      const msg = "With simple keys, collection cannot be used as a key value";
      throw new Error(msg);
    }
  }
  let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || isCollection(key) || (isScalar(key) ? key.type === Scalar.BLOCK_FOLDED || key.type === Scalar.BLOCK_LITERAL : typeof key === "object"));
  ctx = Object.assign({}, ctx, {
    allNullValues: false,
    implicitKey: !explicitKey && (simpleKeys || !allNullValues),
    indent: indent + indentStep
  });
  let keyCommentDone = false;
  let chompKeep = false;
  let str = stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
  if (!explicitKey && !ctx.inFlow && str.length > 1024) {
    if (simpleKeys)
      throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
    explicitKey = true;
  }
  if (ctx.inFlow) {
    if (allNullValues || value == null) {
      if (keyCommentDone && onComment)
        onComment();
      return str === "" ? "?" : explicitKey ? `? ${str}` : str;
    }
  } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
    str = `? ${str}`;
    if (keyComment && !keyCommentDone) {
      str += lineComment(str, ctx.indent, commentString(keyComment));
    } else if (chompKeep && onChompKeep)
      onChompKeep();
    return str;
  }
  if (keyCommentDone)
    keyComment = null;
  if (explicitKey) {
    if (keyComment)
      str += lineComment(str, ctx.indent, commentString(keyComment));
    str = `? ${str}
${indent}:`;
  } else {
    str = `${str}:`;
    if (keyComment)
      str += lineComment(str, ctx.indent, commentString(keyComment));
  }
  let vsb, vcb, valueComment;
  if (isNode(value)) {
    vsb = !!value.spaceBefore;
    vcb = value.commentBefore;
    valueComment = value.comment;
  } else {
    vsb = false;
    vcb = null;
    valueComment = null;
    if (value && typeof value === "object")
      value = doc.createNode(value);
  }
  ctx.implicitKey = false;
  if (!explicitKey && !keyComment && isScalar(value))
    ctx.indentAtStart = str.length + 1;
  chompKeep = false;
  if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && isSeq(value) && !value.flow && !value.tag && !value.anchor) {
    ctx.indent = ctx.indent.substring(2);
  }
  let valueCommentDone = false;
  const valueStr = stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
  let ws = " ";
  if (keyComment || vsb || vcb) {
    ws = vsb ? "\n" : "";
    if (vcb) {
      const cs = commentString(vcb);
      ws += `
${indentComment(cs, ctx.indent)}`;
    }
    if (valueStr === "" && !ctx.inFlow) {
      if (ws === "\n" && valueComment)
        ws = "\n\n";
    } else {
      ws += `
${ctx.indent}`;
    }
  } else if (!explicitKey && isCollection(value)) {
    const vs0 = valueStr[0];
    const nl0 = valueStr.indexOf("\n");
    const hasNewline = nl0 !== -1;
    const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
    if (hasNewline || !flow) {
      let hasPropsLine = false;
      if (hasNewline && (vs0 === "&" || vs0 === "!")) {
        let sp0 = valueStr.indexOf(" ");
        if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
          sp0 = valueStr.indexOf(" ", sp0 + 1);
        }
        if (sp0 === -1 || nl0 < sp0)
          hasPropsLine = true;
      }
      if (!hasPropsLine)
        ws = `
${ctx.indent}`;
    }
  } else if (valueStr === "" || valueStr[0] === "\n") {
    ws = "";
  }
  str += ws + valueStr;
  if (ctx.inFlow) {
    if (valueCommentDone && onComment)
      onComment();
  } else if (valueComment && !valueCommentDone) {
    str += lineComment(str, ctx.indent, commentString(valueComment));
  } else if (chompKeep && onChompKeep) {
    onChompKeep();
  }
  return str;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/log.js
function warn(logLevel, warning) {
  if (logLevel === "debug" || logLevel === "warn") {
    console.warn(warning);
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/merge.js
var MERGE_KEY = "<<";
var merge = {
  identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
  default: "key",
  tag: "tag:yaml.org,2002:merge",
  test: /^<<$/,
  resolve: () => Object.assign(new Scalar(Symbol(MERGE_KEY)), {
    addToJSMap: addMergeToJSMap
  }),
  stringify: () => MERGE_KEY
};
var isMergeKey = (ctx, key) => (merge.identify(key) || isScalar(key) && (!key.type || key.type === Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
function addMergeToJSMap(ctx, map2, value) {
  const source = resolveAliasValue(ctx, value);
  if (isSeq(source))
    for (const it of source.items)
      mergeValue(ctx, map2, it);
  else if (Array.isArray(source))
    for (const it of source)
      mergeValue(ctx, map2, it);
  else
    mergeValue(ctx, map2, source);
}
function mergeValue(ctx, map2, value) {
  const source = resolveAliasValue(ctx, value);
  if (!isMap(source))
    throw new Error("Merge sources must be maps or map aliases");
  const srcMap = source.toJSON(null, ctx, Map);
  for (const [key, value2] of srcMap) {
    if (map2 instanceof Map) {
      if (!map2.has(key))
        map2.set(key, value2);
    } else if (map2 instanceof Set) {
      map2.add(key);
    } else if (!Object.prototype.hasOwnProperty.call(map2, key)) {
      Object.defineProperty(map2, key, {
        value: value2,
        writable: true,
        enumerable: true,
        configurable: true
      });
    }
  }
  return map2;
}
function resolveAliasValue(ctx, value) {
  return ctx && isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/addPairToJSMap.js
function addPairToJSMap(ctx, map2, { key, value }) {
  if (isNode(key) && key.addToJSMap)
    key.addToJSMap(ctx, map2, value);
  else if (isMergeKey(ctx, key))
    addMergeToJSMap(ctx, map2, value);
  else {
    const jsKey = toJS(key, "", ctx);
    if (map2 instanceof Map) {
      map2.set(jsKey, toJS(value, jsKey, ctx));
    } else if (map2 instanceof Set) {
      map2.add(jsKey);
    } else {
      const stringKey = stringifyKey(key, jsKey, ctx);
      const jsValue = toJS(value, stringKey, ctx);
      if (stringKey in map2)
        Object.defineProperty(map2, stringKey, {
          value: jsValue,
          writable: true,
          enumerable: true,
          configurable: true
        });
      else
        map2[stringKey] = jsValue;
    }
  }
  return map2;
}
function stringifyKey(key, jsKey, ctx) {
  if (jsKey === null)
    return "";
  if (typeof jsKey !== "object")
    return String(jsKey);
  if (isNode(key) && ctx?.doc) {
    const strCtx = createStringifyContext(ctx.doc, {});
    strCtx.anchors = /* @__PURE__ */ new Set();
    for (const node of ctx.anchors.keys())
      strCtx.anchors.add(node.anchor);
    strCtx.inFlow = true;
    strCtx.inStringifyKey = true;
    const strKey = key.toString(strCtx);
    if (!ctx.mapKeyWarned) {
      let jsonStr = JSON.stringify(strKey);
      if (jsonStr.length > 40)
        jsonStr = jsonStr.substring(0, 36) + '..."';
      warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
      ctx.mapKeyWarned = true;
    }
    return strKey;
  }
  return JSON.stringify(jsKey);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/Pair.js
function createPair(key, value, ctx) {
  const k = createNode(key, void 0, ctx);
  const v = createNode(value, void 0, ctx);
  return new Pair(k, v);
}
var Pair = class _Pair {
  constructor(key, value = null) {
    Object.defineProperty(this, NODE_TYPE, { value: PAIR });
    this.key = key;
    this.value = value;
  }
  clone(schema4) {
    let { key, value } = this;
    if (isNode(key))
      key = key.clone(schema4);
    if (isNode(value))
      value = value.clone(schema4);
    return new _Pair(key, value);
  }
  toJSON(_, ctx) {
    const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
    return addPairToJSMap(ctx, pair, this);
  }
  toString(ctx, onComment, onChompKeep) {
    return ctx?.doc ? stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyCollection.js
function stringifyCollection(collection, ctx, options) {
  const flow = ctx.inFlow ?? collection.flow;
  const stringify4 = flow ? stringifyFlowCollection : stringifyBlockCollection;
  return stringify4(collection, ctx, options);
}
function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
  const { indent, options: { commentString } } = ctx;
  const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
  let chompKeep = false;
  const lines = [];
  for (let i = 0; i < items.length; ++i) {
    const item = items[i];
    let comment2 = null;
    if (isNode(item)) {
      if (!chompKeep && item.spaceBefore)
        lines.push("");
      addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
      if (item.comment)
        comment2 = item.comment;
    } else if (isPair(item)) {
      const ik = isNode(item.key) ? item.key : null;
      if (ik) {
        if (!chompKeep && ik.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
      }
    }
    chompKeep = false;
    let str2 = stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
    if (comment2)
      str2 += lineComment(str2, itemIndent, commentString(comment2));
    if (chompKeep && comment2)
      chompKeep = false;
    lines.push(blockItemPrefix + str2);
  }
  let str;
  if (lines.length === 0) {
    str = flowChars.start + flowChars.end;
  } else {
    str = lines[0];
    for (let i = 1; i < lines.length; ++i) {
      const line = lines[i];
      str += line ? `
${indent}${line}` : "\n";
    }
  }
  if (comment) {
    str += "\n" + indentComment(commentString(comment), indent);
    if (onComment)
      onComment();
  } else if (chompKeep && onChompKeep)
    onChompKeep();
  return str;
}
function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
  const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
  itemIndent += indentStep;
  const itemCtx = Object.assign({}, ctx, {
    indent: itemIndent,
    inFlow: true,
    type: null
  });
  let reqNewline = false;
  let linesAtValue = 0;
  const lines = [];
  for (let i = 0; i < items.length; ++i) {
    const item = items[i];
    let comment = null;
    if (isNode(item)) {
      if (item.spaceBefore)
        lines.push("");
      addCommentBefore(ctx, lines, item.commentBefore, false);
      if (item.comment)
        comment = item.comment;
    } else if (isPair(item)) {
      const ik = isNode(item.key) ? item.key : null;
      if (ik) {
        if (ik.spaceBefore)
          lines.push("");
        addCommentBefore(ctx, lines, ik.commentBefore, false);
        if (ik.comment)
          reqNewline = true;
      }
      const iv = isNode(item.value) ? item.value : null;
      if (iv) {
        if (iv.comment)
          comment = iv.comment;
        if (iv.commentBefore)
          reqNewline = true;
      } else if (item.value == null && ik?.comment) {
        comment = ik.comment;
      }
    }
    if (comment)
      reqNewline = true;
    let str = stringify(item, itemCtx, () => comment = null);
    reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
    if (i < items.length - 1) {
      str += ",";
    } else if (ctx.options.trailingComma) {
      if (ctx.options.lineWidth > 0) {
        reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
      }
      if (reqNewline) {
        str += ",";
      }
    }
    if (comment)
      str += lineComment(str, itemIndent, commentString(comment));
    lines.push(str);
    linesAtValue = lines.length;
  }
  const { start, end } = flowChars;
  if (lines.length === 0) {
    return start + end;
  } else {
    if (!reqNewline) {
      const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
      reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
    }
    if (reqNewline) {
      let str = start;
      for (const line of lines)
        str += line ? `
${indentStep}${indent}${line}` : "\n";
      return `${str}
${indent}${end}`;
    } else {
      return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
    }
  }
}
function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
  if (comment && chompKeep)
    comment = comment.replace(/^\n+/, "");
  if (comment) {
    const ic = indentComment(commentString(comment), indent);
    lines.push(ic.trimStart());
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/YAMLMap.js
function findPair(items, key) {
  const k = isScalar(key) ? key.value : key;
  for (const it of items) {
    if (isPair(it)) {
      if (it.key === key || it.key === k)
        return it;
      if (isScalar(it.key) && it.key.value === k)
        return it;
    }
  }
  return void 0;
}
var YAMLMap = class extends Collection {
  static get tagName() {
    return "tag:yaml.org,2002:map";
  }
  constructor(schema4) {
    super(MAP, schema4);
    this.items = [];
  }
  /**
   * A generic collection parsing method that can be extended
   * to other node classes that inherit from YAMLMap
   */
  static from(schema4, obj, ctx) {
    const { keepUndefined, replacer } = ctx;
    const map2 = new this(schema4);
    const add = (key, value) => {
      if (typeof replacer === "function")
        value = replacer.call(obj, key, value);
      else if (Array.isArray(replacer) && !replacer.includes(key))
        return;
      if (value !== void 0 || keepUndefined)
        map2.items.push(createPair(key, value, ctx));
    };
    if (obj instanceof Map) {
      for (const [key, value] of obj)
        add(key, value);
    } else if (obj && typeof obj === "object") {
      for (const key of Object.keys(obj))
        add(key, obj[key]);
    }
    if (typeof schema4.sortMapEntries === "function") {
      map2.items.sort(schema4.sortMapEntries);
    }
    return map2;
  }
  /**
   * Adds a value to the collection.
   *
   * @param overwrite - If not set `true`, using a key that is already in the
   *   collection will throw. Otherwise, overwrites the previous value.
   */
  add(pair, overwrite) {
    let _pair;
    if (isPair(pair))
      _pair = pair;
    else if (!pair || typeof pair !== "object" || !("key" in pair)) {
      _pair = new Pair(pair, pair?.value);
    } else
      _pair = new Pair(pair.key, pair.value);
    const prev = findPair(this.items, _pair.key);
    const sortEntries = this.schema?.sortMapEntries;
    if (prev) {
      if (!overwrite)
        throw new Error(`Key ${_pair.key} already set`);
      if (isScalar(prev.value) && isScalarValue(_pair.value))
        prev.value.value = _pair.value;
      else
        prev.value = _pair.value;
    } else if (sortEntries) {
      const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
      if (i === -1)
        this.items.push(_pair);
      else
        this.items.splice(i, 0, _pair);
    } else {
      this.items.push(_pair);
    }
  }
  delete(key) {
    const it = findPair(this.items, key);
    if (!it)
      return false;
    const del = this.items.splice(this.items.indexOf(it), 1);
    return del.length > 0;
  }
  get(key, keepScalar) {
    const it = findPair(this.items, key);
    const node = it?.value;
    return (!keepScalar && isScalar(node) ? node.value : node) ?? void 0;
  }
  has(key) {
    return !!findPair(this.items, key);
  }
  set(key, value) {
    this.add(new Pair(key, value), true);
  }
  /**
   * @param ctx - Conversion context, originally set in Document#toJS()
   * @param {Class} Type - If set, forces the returned collection type
   * @returns Instance of Type, Map, or Object
   */
  toJSON(_, ctx, Type) {
    const map2 = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
    if (ctx?.onCreate)
      ctx.onCreate(map2);
    for (const item of this.items)
      addPairToJSMap(ctx, map2, item);
    return map2;
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    for (const item of this.items) {
      if (!isPair(item))
        throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
    }
    if (!ctx.allNullValues && this.hasAllNullValues(false))
      ctx = Object.assign({}, ctx, { allNullValues: true });
    return stringifyCollection(this, ctx, {
      blockItemPrefix: "",
      flowChars: { start: "{", end: "}" },
      itemIndent: ctx.indent || "",
      onChompKeep,
      onComment
    });
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/map.js
var map = {
  collection: "map",
  default: true,
  nodeClass: YAMLMap,
  tag: "tag:yaml.org,2002:map",
  resolve(map2, onError) {
    if (!isMap(map2))
      onError("Expected a mapping for this tag");
    return map2;
  },
  createNode: (schema4, obj, ctx) => YAMLMap.from(schema4, obj, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/nodes/YAMLSeq.js
var YAMLSeq = class extends Collection {
  static get tagName() {
    return "tag:yaml.org,2002:seq";
  }
  constructor(schema4) {
    super(SEQ, schema4);
    this.items = [];
  }
  add(value) {
    this.items.push(value);
  }
  /**
   * Removes a value from the collection.
   *
   * `key` must contain a representation of an integer for this to succeed.
   * It may be wrapped in a `Scalar`.
   *
   * @returns `true` if the item was found and removed.
   */
  delete(key) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      return false;
    const del = this.items.splice(idx, 1);
    return del.length > 0;
  }
  get(key, keepScalar) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      return void 0;
    const it = this.items[idx];
    return !keepScalar && isScalar(it) ? it.value : it;
  }
  /**
   * Checks if the collection includes a value with the key `key`.
   *
   * `key` must contain a representation of an integer for this to succeed.
   * It may be wrapped in a `Scalar`.
   */
  has(key) {
    const idx = asItemIndex(key);
    return typeof idx === "number" && idx < this.items.length;
  }
  /**
   * Sets a value in this collection. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   *
   * If `key` does not contain a representation of an integer, this will throw.
   * It may be wrapped in a `Scalar`.
   */
  set(key, value) {
    const idx = asItemIndex(key);
    if (typeof idx !== "number")
      throw new Error(`Expected a valid index, not ${key}.`);
    const prev = this.items[idx];
    if (isScalar(prev) && isScalarValue(value))
      prev.value = value;
    else
      this.items[idx] = value;
  }
  toJSON(_, ctx) {
    const seq2 = [];
    if (ctx?.onCreate)
      ctx.onCreate(seq2);
    let i = 0;
    for (const item of this.items)
      seq2.push(toJS(item, String(i++), ctx));
    return seq2;
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    return stringifyCollection(this, ctx, {
      blockItemPrefix: "- ",
      flowChars: { start: "[", end: "]" },
      itemIndent: (ctx.indent || "") + "  ",
      onChompKeep,
      onComment
    });
  }
  static from(schema4, obj, ctx) {
    const { replacer } = ctx;
    const seq2 = new this(schema4);
    if (obj && Symbol.iterator in Object(obj)) {
      let i = 0;
      for (let it of obj) {
        if (typeof replacer === "function") {
          const key = obj instanceof Set ? it : String(i++);
          it = replacer.call(obj, key, it);
        }
        seq2.items.push(createNode(it, void 0, ctx));
      }
    }
    return seq2;
  }
};
function asItemIndex(key) {
  let idx = isScalar(key) ? key.value : key;
  if (idx && typeof idx === "string")
    idx = Number(idx);
  return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/seq.js
var seq = {
  collection: "seq",
  default: true,
  nodeClass: YAMLSeq,
  tag: "tag:yaml.org,2002:seq",
  resolve(seq2, onError) {
    if (!isSeq(seq2))
      onError("Expected a sequence for this tag");
    return seq2;
  },
  createNode: (schema4, obj, ctx) => YAMLSeq.from(schema4, obj, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/string.js
var string = {
  identify: (value) => typeof value === "string",
  default: true,
  tag: "tag:yaml.org,2002:str",
  resolve: (str) => str,
  stringify(item, ctx, onComment, onChompKeep) {
    ctx = Object.assign({ actualString: true }, ctx);
    return stringifyString(item, ctx, onComment, onChompKeep);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/common/null.js
var nullTag = {
  identify: (value) => value == null,
  createNode: () => new Scalar(null),
  default: true,
  tag: "tag:yaml.org,2002:null",
  test: /^(?:~|[Nn]ull|NULL)?$/,
  resolve: () => new Scalar(null),
  stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/bool.js
var boolTag = {
  identify: (value) => typeof value === "boolean",
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
  resolve: (str) => new Scalar(str[0] === "t" || str[0] === "T"),
  stringify({ source, value }, ctx) {
    if (source && boolTag.test.test(source)) {
      const sv = source[0] === "t" || source[0] === "T";
      if (value === sv)
        return source;
    }
    return value ? ctx.options.trueStr : ctx.options.falseStr;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyNumber.js
function stringifyNumber({ format, minFractionDigits, tag, value }) {
  if (typeof value === "bigint")
    return String(value);
  const num = typeof value === "number" ? value : Number(value);
  if (!isFinite(num))
    return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
  let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
  if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
    let i = n.indexOf(".");
    if (i < 0) {
      i = n.length;
      n += ".";
    }
    let d = minFractionDigits - (n.length - i - 1);
    while (d-- > 0)
      n += "0";
  }
  return n;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/float.js
var floatNaN = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
  resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
  stringify: stringifyNumber
};
var floatExp = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "EXP",
  test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
  resolve: (str) => parseFloat(str),
  stringify(node) {
    const num = Number(node.value);
    return isFinite(num) ? num.toExponential() : stringifyNumber(node);
  }
};
var float = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
  resolve(str) {
    const node = new Scalar(parseFloat(str));
    const dot = str.indexOf(".");
    if (dot !== -1 && str[str.length - 1] === "0")
      node.minFractionDigits = str.length - dot - 1;
    return node;
  },
  stringify: stringifyNumber
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/int.js
var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
function intStringify(node, radix, prefix) {
  const { value } = node;
  if (intIdentify(value) && value >= 0)
    return prefix + value.toString(radix);
  return stringifyNumber(node);
}
var intOct = {
  identify: (value) => intIdentify(value) && value >= 0,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "OCT",
  test: /^0o[0-7]+$/,
  resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
  stringify: (node) => intStringify(node, 8, "0o")
};
var int = {
  identify: intIdentify,
  default: true,
  tag: "tag:yaml.org,2002:int",
  test: /^[-+]?[0-9]+$/,
  resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
  stringify: stringifyNumber
};
var intHex = {
  identify: (value) => intIdentify(value) && value >= 0,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "HEX",
  test: /^0x[0-9a-fA-F]+$/,
  resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
  stringify: (node) => intStringify(node, 16, "0x")
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/core/schema.js
var schema = [
  map,
  seq,
  string,
  nullTag,
  boolTag,
  intOct,
  int,
  intHex,
  floatNaN,
  floatExp,
  float
];

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/json/schema.js
function intIdentify2(value) {
  return typeof value === "bigint" || Number.isInteger(value);
}
var stringifyJSON = ({ value }) => JSON.stringify(value);
var jsonScalars = [
  {
    identify: (value) => typeof value === "string",
    default: true,
    tag: "tag:yaml.org,2002:str",
    resolve: (str) => str,
    stringify: stringifyJSON
  },
  {
    identify: (value) => value == null,
    createNode: () => new Scalar(null),
    default: true,
    tag: "tag:yaml.org,2002:null",
    test: /^null$/,
    resolve: () => null,
    stringify: stringifyJSON
  },
  {
    identify: (value) => typeof value === "boolean",
    default: true,
    tag: "tag:yaml.org,2002:bool",
    test: /^true$|^false$/,
    resolve: (str) => str === "true",
    stringify: stringifyJSON
  },
  {
    identify: intIdentify2,
    default: true,
    tag: "tag:yaml.org,2002:int",
    test: /^-?(?:0|[1-9][0-9]*)$/,
    resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
    stringify: ({ value }) => intIdentify2(value) ? value.toString() : JSON.stringify(value)
  },
  {
    identify: (value) => typeof value === "number",
    default: true,
    tag: "tag:yaml.org,2002:float",
    test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
    resolve: (str) => parseFloat(str),
    stringify: stringifyJSON
  }
];
var jsonError = {
  default: true,
  tag: "",
  test: /^/,
  resolve(str, onError) {
    onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
    return str;
  }
};
var schema2 = [map, seq].concat(jsonScalars, jsonError);

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/binary.js
var binary = {
  identify: (value) => value instanceof Uint8Array,
  // Buffer inherits from Uint8Array
  default: false,
  tag: "tag:yaml.org,2002:binary",
  /**
   * Returns a Buffer in node and an Uint8Array in browsers
   *
   * To use the resulting buffer as an image, you'll want to do something like:
   *
   *   const blob = new Blob([buffer], { type: 'image/jpeg' })
   *   document.querySelector('#photo').src = URL.createObjectURL(blob)
   */
  resolve(src, onError) {
    if (typeof atob === "function") {
      const str = atob(src.replace(/[\n\r]/g, ""));
      const buffer = new Uint8Array(str.length);
      for (let i = 0; i < str.length; ++i)
        buffer[i] = str.charCodeAt(i);
      return buffer;
    } else {
      onError("This environment does not support reading binary tags; either Buffer or atob is required");
      return src;
    }
  },
  stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
    if (!value)
      return "";
    const buf = value;
    let str;
    if (typeof btoa === "function") {
      let s = "";
      for (let i = 0; i < buf.length; ++i)
        s += String.fromCharCode(buf[i]);
      str = btoa(s);
    } else {
      throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
    }
    type ?? (type = Scalar.BLOCK_LITERAL);
    if (type !== Scalar.QUOTE_DOUBLE) {
      const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
      const n = Math.ceil(str.length / lineWidth);
      const lines = new Array(n);
      for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
        lines[i] = str.substr(o, lineWidth);
      }
      str = lines.join(type === Scalar.BLOCK_LITERAL ? "\n" : " ");
    }
    return stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/pairs.js
function resolvePairs(seq2, onError) {
  if (isSeq(seq2)) {
    for (let i = 0; i < seq2.items.length; ++i) {
      let item = seq2.items[i];
      if (isPair(item))
        continue;
      else if (isMap(item)) {
        if (item.items.length > 1)
          onError("Each pair must have its own sequence indicator");
        const pair = item.items[0] || new Pair(new Scalar(null));
        if (item.commentBefore)
          pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
        if (item.comment) {
          const cn = pair.value ?? pair.key;
          cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
        }
        item = pair;
      }
      seq2.items[i] = isPair(item) ? item : new Pair(item);
    }
  } else
    onError("Expected a sequence for this tag");
  return seq2;
}
function createPairs(schema4, iterable, ctx) {
  const { replacer } = ctx;
  const pairs2 = new YAMLSeq(schema4);
  pairs2.tag = "tag:yaml.org,2002:pairs";
  let i = 0;
  if (iterable && Symbol.iterator in Object(iterable))
    for (let it of iterable) {
      if (typeof replacer === "function")
        it = replacer.call(iterable, String(i++), it);
      let key, value;
      if (Array.isArray(it)) {
        if (it.length === 2) {
          key = it[0];
          value = it[1];
        } else
          throw new TypeError(`Expected [key, value] tuple: ${it}`);
      } else if (it && it instanceof Object) {
        const keys = Object.keys(it);
        if (keys.length === 1) {
          key = keys[0];
          value = it[key];
        } else {
          throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
        }
      } else {
        key = it;
      }
      pairs2.items.push(createPair(key, value, ctx));
    }
  return pairs2;
}
var pairs = {
  collection: "seq",
  default: false,
  tag: "tag:yaml.org,2002:pairs",
  resolve: resolvePairs,
  createNode: createPairs
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/omap.js
var YAMLOMap = class _YAMLOMap extends YAMLSeq {
  constructor() {
    super();
    this.add = YAMLMap.prototype.add.bind(this);
    this.delete = YAMLMap.prototype.delete.bind(this);
    this.get = YAMLMap.prototype.get.bind(this);
    this.has = YAMLMap.prototype.has.bind(this);
    this.set = YAMLMap.prototype.set.bind(this);
    this.tag = _YAMLOMap.tag;
  }
  /**
   * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
   * but TypeScript won't allow widening the signature of a child method.
   */
  toJSON(_, ctx) {
    if (!ctx)
      return super.toJSON(_);
    const map2 = /* @__PURE__ */ new Map();
    if (ctx?.onCreate)
      ctx.onCreate(map2);
    for (const pair of this.items) {
      let key, value;
      if (isPair(pair)) {
        key = toJS(pair.key, "", ctx);
        value = toJS(pair.value, key, ctx);
      } else {
        key = toJS(pair, "", ctx);
      }
      if (map2.has(key))
        throw new Error("Ordered maps must not include duplicate keys");
      map2.set(key, value);
    }
    return map2;
  }
  static from(schema4, iterable, ctx) {
    const pairs2 = createPairs(schema4, iterable, ctx);
    const omap2 = new this();
    omap2.items = pairs2.items;
    return omap2;
  }
};
YAMLOMap.tag = "tag:yaml.org,2002:omap";
var omap = {
  collection: "seq",
  identify: (value) => value instanceof Map,
  nodeClass: YAMLOMap,
  default: false,
  tag: "tag:yaml.org,2002:omap",
  resolve(seq2, onError) {
    const pairs2 = resolvePairs(seq2, onError);
    const seenKeys = [];
    for (const { key } of pairs2.items) {
      if (isScalar(key)) {
        if (seenKeys.includes(key.value)) {
          onError(`Ordered maps must not include duplicate keys: ${key.value}`);
        } else {
          seenKeys.push(key.value);
        }
      }
    }
    return Object.assign(new YAMLOMap(), pairs2);
  },
  createNode: (schema4, iterable, ctx) => YAMLOMap.from(schema4, iterable, ctx)
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/bool.js
function boolStringify({ value, source }, ctx) {
  const boolObj = value ? trueTag : falseTag;
  if (source && boolObj.test.test(source))
    return source;
  return value ? ctx.options.trueStr : ctx.options.falseStr;
}
var trueTag = {
  identify: (value) => value === true,
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
  resolve: () => new Scalar(true),
  stringify: boolStringify
};
var falseTag = {
  identify: (value) => value === false,
  default: true,
  tag: "tag:yaml.org,2002:bool",
  test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
  resolve: () => new Scalar(false),
  stringify: boolStringify
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/float.js
var floatNaN2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
  resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
  stringify: stringifyNumber
};
var floatExp2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "EXP",
  test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
  resolve: (str) => parseFloat(str.replace(/_/g, "")),
  stringify(node) {
    const num = Number(node.value);
    return isFinite(num) ? num.toExponential() : stringifyNumber(node);
  }
};
var float2 = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
  resolve(str) {
    const node = new Scalar(parseFloat(str.replace(/_/g, "")));
    const dot = str.indexOf(".");
    if (dot !== -1) {
      const f = str.substring(dot + 1).replace(/_/g, "");
      if (f[f.length - 1] === "0")
        node.minFractionDigits = f.length;
    }
    return node;
  },
  stringify: stringifyNumber
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/int.js
var intIdentify3 = (value) => typeof value === "bigint" || Number.isInteger(value);
function intResolve2(str, offset, radix, { intAsBigInt }) {
  const sign = str[0];
  if (sign === "-" || sign === "+")
    offset += 1;
  str = str.substring(offset).replace(/_/g, "");
  if (intAsBigInt) {
    switch (radix) {
      case 2:
        str = `0b${str}`;
        break;
      case 8:
        str = `0o${str}`;
        break;
      case 16:
        str = `0x${str}`;
        break;
    }
    const n2 = BigInt(str);
    return sign === "-" ? BigInt(-1) * n2 : n2;
  }
  const n = parseInt(str, radix);
  return sign === "-" ? -1 * n : n;
}
function intStringify2(node, radix, prefix) {
  const { value } = node;
  if (intIdentify3(value)) {
    const str = value.toString(radix);
    return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
  }
  return stringifyNumber(node);
}
var intBin = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "BIN",
  test: /^[-+]?0b[0-1_]+$/,
  resolve: (str, _onError, opt) => intResolve2(str, 2, 2, opt),
  stringify: (node) => intStringify2(node, 2, "0b")
};
var intOct2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "OCT",
  test: /^[-+]?0[0-7_]+$/,
  resolve: (str, _onError, opt) => intResolve2(str, 1, 8, opt),
  stringify: (node) => intStringify2(node, 8, "0")
};
var int2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  test: /^[-+]?[0-9][0-9_]*$/,
  resolve: (str, _onError, opt) => intResolve2(str, 0, 10, opt),
  stringify: stringifyNumber
};
var intHex2 = {
  identify: intIdentify3,
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "HEX",
  test: /^[-+]?0x[0-9a-fA-F_]+$/,
  resolve: (str, _onError, opt) => intResolve2(str, 2, 16, opt),
  stringify: (node) => intStringify2(node, 16, "0x")
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/set.js
var YAMLSet = class _YAMLSet extends YAMLMap {
  constructor(schema4) {
    super(schema4);
    this.tag = _YAMLSet.tag;
  }
  add(key) {
    let pair;
    if (isPair(key))
      pair = key;
    else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
      pair = new Pair(key.key, null);
    else
      pair = new Pair(key, null);
    const prev = findPair(this.items, pair.key);
    if (!prev)
      this.items.push(pair);
  }
  /**
   * If `keepPair` is `true`, returns the Pair matching `key`.
   * Otherwise, returns the value of that Pair's key.
   */
  get(key, keepPair) {
    const pair = findPair(this.items, key);
    return !keepPair && isPair(pair) ? isScalar(pair.key) ? pair.key.value : pair.key : pair;
  }
  set(key, value) {
    if (typeof value !== "boolean")
      throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
    const prev = findPair(this.items, key);
    if (prev && !value) {
      this.items.splice(this.items.indexOf(prev), 1);
    } else if (!prev && value) {
      this.items.push(new Pair(key));
    }
  }
  toJSON(_, ctx) {
    return super.toJSON(_, ctx, Set);
  }
  toString(ctx, onComment, onChompKeep) {
    if (!ctx)
      return JSON.stringify(this);
    if (this.hasAllNullValues(true))
      return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
    else
      throw new Error("Set items must all have null values");
  }
  static from(schema4, iterable, ctx) {
    const { replacer } = ctx;
    const set2 = new this(schema4);
    if (iterable && Symbol.iterator in Object(iterable))
      for (let value of iterable) {
        if (typeof replacer === "function")
          value = replacer.call(iterable, value, value);
        set2.items.push(createPair(value, null, ctx));
      }
    return set2;
  }
};
YAMLSet.tag = "tag:yaml.org,2002:set";
var set = {
  collection: "map",
  identify: (value) => value instanceof Set,
  nodeClass: YAMLSet,
  default: false,
  tag: "tag:yaml.org,2002:set",
  createNode: (schema4, iterable, ctx) => YAMLSet.from(schema4, iterable, ctx),
  resolve(map2, onError) {
    if (isMap(map2)) {
      if (map2.hasAllNullValues(true))
        return Object.assign(new YAMLSet(), map2);
      else
        onError("Set items must all have null values");
    } else
      onError("Expected a mapping for this tag");
    return map2;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/timestamp.js
function parseSexagesimal(str, asBigInt) {
  const sign = str[0];
  const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
  const num = (n) => asBigInt ? BigInt(n) : Number(n);
  const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
  return sign === "-" ? num(-1) * res : res;
}
function stringifySexagesimal(node) {
  let { value } = node;
  let num = (n) => n;
  if (typeof value === "bigint")
    num = (n) => BigInt(n);
  else if (isNaN(value) || !isFinite(value))
    return stringifyNumber(node);
  let sign = "";
  if (value < 0) {
    sign = "-";
    value *= num(-1);
  }
  const _60 = num(60);
  const parts = [value % _60];
  if (value < 60) {
    parts.unshift(0);
  } else {
    value = (value - parts[0]) / _60;
    parts.unshift(value % _60);
    if (value >= 60) {
      value = (value - parts[0]) / _60;
      parts.unshift(value);
    }
  }
  return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
}
var intTime = {
  identify: (value) => typeof value === "bigint" || Number.isInteger(value),
  default: true,
  tag: "tag:yaml.org,2002:int",
  format: "TIME",
  test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
  resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
  stringify: stringifySexagesimal
};
var floatTime = {
  identify: (value) => typeof value === "number",
  default: true,
  tag: "tag:yaml.org,2002:float",
  format: "TIME",
  test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
  resolve: (str) => parseSexagesimal(str, false),
  stringify: stringifySexagesimal
};
var timestamp = {
  identify: (value) => value instanceof Date,
  default: true,
  tag: "tag:yaml.org,2002:timestamp",
  // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
  // may be omitted altogether, resulting in a date format. In such a case, the time part is
  // assumed to be 00:00:00Z (start of day, UTC).
  test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
  resolve(str) {
    const match = str.match(timestamp.test);
    if (!match)
      throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
    const [, year, month, day, hour, minute, second] = match.map(Number);
    const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
    let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
    const tz = match[8];
    if (tz && tz !== "Z") {
      let d = parseSexagesimal(tz, false);
      if (Math.abs(d) < 30)
        d *= 60;
      date -= 6e4 * d;
    }
    return new Date(date);
  },
  stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/yaml-1.1/schema.js
var schema3 = [
  map,
  seq,
  string,
  nullTag,
  trueTag,
  falseTag,
  intBin,
  intOct2,
  int2,
  intHex2,
  floatNaN2,
  floatExp2,
  float2,
  binary,
  merge,
  omap,
  pairs,
  set,
  intTime,
  floatTime,
  timestamp
];

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/tags.js
var schemas = /* @__PURE__ */ new Map([
  ["core", schema],
  ["failsafe", [map, seq, string]],
  ["json", schema2],
  ["yaml11", schema3],
  ["yaml-1.1", schema3]
]);
var tagsByName = {
  binary,
  bool: boolTag,
  float,
  floatExp,
  floatNaN,
  floatTime,
  int,
  intHex,
  intOct,
  intTime,
  map,
  merge,
  null: nullTag,
  omap,
  pairs,
  seq,
  set,
  timestamp
};
var coreKnownTags = {
  "tag:yaml.org,2002:binary": binary,
  "tag:yaml.org,2002:merge": merge,
  "tag:yaml.org,2002:omap": omap,
  "tag:yaml.org,2002:pairs": pairs,
  "tag:yaml.org,2002:set": set,
  "tag:yaml.org,2002:timestamp": timestamp
};
function getTags(customTags, schemaName, addMergeTag) {
  const schemaTags = schemas.get(schemaName);
  if (schemaTags && !customTags) {
    return addMergeTag && !schemaTags.includes(merge) ? schemaTags.concat(merge) : schemaTags.slice();
  }
  let tags = schemaTags;
  if (!tags) {
    if (Array.isArray(customTags))
      tags = [];
    else {
      const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
      throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
    }
  }
  if (Array.isArray(customTags)) {
    for (const tag of customTags)
      tags = tags.concat(tag);
  } else if (typeof customTags === "function") {
    tags = customTags(tags.slice());
  }
  if (addMergeTag)
    tags = tags.concat(merge);
  return tags.reduce((tags2, tag) => {
    const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
    if (!tagObj) {
      const tagName = JSON.stringify(tag);
      const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
      throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
    }
    if (!tags2.includes(tagObj))
      tags2.push(tagObj);
    return tags2;
  }, []);
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/schema/Schema.js
var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
var Schema = class _Schema {
  constructor({ compat, customTags, merge: merge2, resolveKnownTags, schema: schema4, sortMapEntries, toStringDefaults }) {
    this.compat = Array.isArray(compat) ? getTags(compat, "compat") : compat ? getTags(null, compat) : null;
    this.name = typeof schema4 === "string" && schema4 || "core";
    this.knownTags = resolveKnownTags ? coreKnownTags : {};
    this.tags = getTags(customTags, this.name, merge2);
    this.toStringOptions = toStringDefaults ?? null;
    Object.defineProperty(this, MAP, { value: map });
    Object.defineProperty(this, SCALAR, { value: string });
    Object.defineProperty(this, SEQ, { value: seq });
    this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
  }
  clone() {
    const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
    copy.tags = this.tags.slice();
    return copy;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/stringify/stringifyDocument.js
function stringifyDocument(doc, options) {
  const lines = [];
  let hasDirectives = options.directives === true;
  if (options.directives !== false && doc.directives) {
    const dir = doc.directives.toString(doc);
    if (dir) {
      lines.push(dir);
      hasDirectives = true;
    } else if (doc.directives.docStart)
      hasDirectives = true;
  }
  if (hasDirectives)
    lines.push("---");
  const ctx = createStringifyContext(doc, options);
  const { commentString } = ctx.options;
  if (doc.commentBefore) {
    if (lines.length !== 1)
      lines.unshift("");
    const cs = commentString(doc.commentBefore);
    lines.unshift(indentComment(cs, ""));
  }
  let chompKeep = false;
  let contentComment = null;
  if (doc.contents) {
    if (isNode(doc.contents)) {
      if (doc.contents.spaceBefore && hasDirectives)
        lines.push("");
      if (doc.contents.commentBefore) {
        const cs = commentString(doc.contents.commentBefore);
        lines.push(indentComment(cs, ""));
      }
      ctx.forceBlockIndent = !!doc.comment;
      contentComment = doc.contents.comment;
    }
    const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
    let body = stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
    if (contentComment)
      body += lineComment(body, "", commentString(contentComment));
    if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
      lines[lines.length - 1] = `--- ${body}`;
    } else
      lines.push(body);
  } else {
    lines.push(stringify(doc.contents, ctx));
  }
  if (doc.directives?.docEnd) {
    if (doc.comment) {
      const cs = commentString(doc.comment);
      if (cs.includes("\n")) {
        lines.push("...");
        lines.push(indentComment(cs, ""));
      } else {
        lines.push(`... ${cs}`);
      }
    } else {
      lines.push("...");
    }
  } else {
    let dc = doc.comment;
    if (dc && chompKeep)
      dc = dc.replace(/^\n+/, "");
    if (dc) {
      if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
        lines.push("");
      lines.push(indentComment(commentString(dc), ""));
    }
  }
  return lines.join("\n") + "\n";
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/doc/Document.js
var Document = class _Document {
  constructor(value, replacer, options) {
    this.commentBefore = null;
    this.comment = null;
    this.errors = [];
    this.warnings = [];
    Object.defineProperty(this, NODE_TYPE, { value: DOC });
    let _replacer = null;
    if (typeof replacer === "function" || Array.isArray(replacer)) {
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
      replacer = void 0;
    }
    const opt = Object.assign({
      intAsBigInt: false,
      keepSourceTokens: false,
      logLevel: "warn",
      prettyErrors: true,
      strict: true,
      stringKeys: false,
      uniqueKeys: true,
      version: "1.2"
    }, options);
    this.options = opt;
    let { version } = opt;
    if (options?._directives) {
      this.directives = options._directives.atDocument();
      if (this.directives.yaml.explicit)
        version = this.directives.yaml.version;
    } else
      this.directives = new Directives({ version });
    this.setSchema(version, options);
    this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
  }
  /**
   * Create a deep copy of this Document and its contents.
   *
   * Custom Node values that inherit from `Object` still refer to their original instances.
   */
  clone() {
    const copy = Object.create(_Document.prototype, {
      [NODE_TYPE]: { value: DOC }
    });
    copy.commentBefore = this.commentBefore;
    copy.comment = this.comment;
    copy.errors = this.errors.slice();
    copy.warnings = this.warnings.slice();
    copy.options = Object.assign({}, this.options);
    if (this.directives)
      copy.directives = this.directives.clone();
    copy.schema = this.schema.clone();
    copy.contents = isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
    if (this.range)
      copy.range = this.range.slice();
    return copy;
  }
  /** Adds a value to the document. */
  add(value) {
    if (assertCollection(this.contents))
      this.contents.add(value);
  }
  /** Adds a value to the document. */
  addIn(path, value) {
    if (assertCollection(this.contents))
      this.contents.addIn(path, value);
  }
  /**
   * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
   *
   * If `node` already has an anchor, `name` is ignored.
   * Otherwise, the `node.anchor` value will be set to `name`,
   * or if an anchor with that name is already present in the document,
   * `name` will be used as a prefix for a new unique anchor.
   * If `name` is undefined, the generated anchor will use 'a' as a prefix.
   */
  createAlias(node, name) {
    if (!node.anchor) {
      const prev = anchorNames(this);
      node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      !name || prev.has(name) ? findNewAnchor(name || "a", prev) : name;
    }
    return new Alias(node.anchor);
  }
  createNode(value, replacer, options) {
    let _replacer = void 0;
    if (typeof replacer === "function") {
      value = replacer.call({ "": value }, "", value);
      _replacer = replacer;
    } else if (Array.isArray(replacer)) {
      const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
      const asStr = replacer.filter(keyToStr).map(String);
      if (asStr.length > 0)
        replacer = replacer.concat(asStr);
      _replacer = replacer;
    } else if (options === void 0 && replacer) {
      options = replacer;
      replacer = void 0;
    }
    const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
    const { onAnchor, setAnchors, sourceObjects } = createNodeAnchors(
      this,
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      anchorPrefix || "a"
    );
    const ctx = {
      aliasDuplicateObjects: aliasDuplicateObjects ?? true,
      keepUndefined: keepUndefined ?? false,
      onAnchor,
      onTagObj,
      replacer: _replacer,
      schema: this.schema,
      sourceObjects
    };
    const node = createNode(value, tag, ctx);
    if (flow && isCollection(node))
      node.flow = true;
    setAnchors();
    return node;
  }
  /**
   * Convert a key and a value into a `Pair` using the current schema,
   * recursively wrapping all values as `Scalar` or `Collection` nodes.
   */
  createPair(key, value, options = {}) {
    const k = this.createNode(key, null, options);
    const v = this.createNode(value, null, options);
    return new Pair(k, v);
  }
  /**
   * Removes a value from the document.
   * @returns `true` if the item was found and removed.
   */
  delete(key) {
    return assertCollection(this.contents) ? this.contents.delete(key) : false;
  }
  /**
   * Removes a value from the document.
   * @returns `true` if the item was found and removed.
   */
  deleteIn(path) {
    if (isEmptyPath(path)) {
      if (this.contents == null)
        return false;
      this.contents = null;
      return true;
    }
    return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
  }
  /**
   * Returns item at `key`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  get(key, keepScalar) {
    return isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
  }
  /**
   * Returns item at `path`, or `undefined` if not found. By default unwraps
   * scalar values from their surrounding node; to disable set `keepScalar` to
   * `true` (collections are always returned intact).
   */
  getIn(path, keepScalar) {
    if (isEmptyPath(path))
      return !keepScalar && isScalar(this.contents) ? this.contents.value : this.contents;
    return isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
  }
  /**
   * Checks if the document includes a value with the key `key`.
   */
  has(key) {
    return isCollection(this.contents) ? this.contents.has(key) : false;
  }
  /**
   * Checks if the document includes a value at `path`.
   */
  hasIn(path) {
    if (isEmptyPath(path))
      return this.contents !== void 0;
    return isCollection(this.contents) ? this.contents.hasIn(path) : false;
  }
  /**
   * Sets a value in this document. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  set(key, value) {
    if (this.contents == null) {
      this.contents = collectionFromPath(this.schema, [key], value);
    } else if (assertCollection(this.contents)) {
      this.contents.set(key, value);
    }
  }
  /**
   * Sets a value in this document. For `!!set`, `value` needs to be a
   * boolean to add/remove the item from the set.
   */
  setIn(path, value) {
    if (isEmptyPath(path)) {
      this.contents = value;
    } else if (this.contents == null) {
      this.contents = collectionFromPath(this.schema, Array.from(path), value);
    } else if (assertCollection(this.contents)) {
      this.contents.setIn(path, value);
    }
  }
  /**
   * Change the YAML version and schema used by the document.
   * A `null` version disables support for directives, explicit tags, anchors, and aliases.
   * It also requires the `schema` option to be given as a `Schema` instance value.
   *
   * Overrides all previously set schema options.
   */
  setSchema(version, options = {}) {
    if (typeof version === "number")
      version = String(version);
    let opt;
    switch (version) {
      case "1.1":
        if (this.directives)
          this.directives.yaml.version = "1.1";
        else
          this.directives = new Directives({ version: "1.1" });
        opt = { resolveKnownTags: false, schema: "yaml-1.1" };
        break;
      case "1.2":
      case "next":
        if (this.directives)
          this.directives.yaml.version = version;
        else
          this.directives = new Directives({ version });
        opt = { resolveKnownTags: true, schema: "core" };
        break;
      case null:
        if (this.directives)
          delete this.directives;
        opt = null;
        break;
      default: {
        const sv = JSON.stringify(version);
        throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
      }
    }
    if (options.schema instanceof Object)
      this.schema = options.schema;
    else if (opt)
      this.schema = new Schema(Object.assign(opt, options));
    else
      throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
  }
  // json & jsonArg are only used from toJSON()
  toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
    const ctx = {
      anchors: /* @__PURE__ */ new Map(),
      doc: this,
      keep: !json,
      mapAsMap: mapAsMap === true,
      mapKeyWarned: false,
      maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
    };
    const res = toJS(this.contents, jsonArg ?? "", ctx);
    if (typeof onAnchor === "function")
      for (const { count, res: res2 } of ctx.anchors.values())
        onAnchor(res2, count);
    return typeof reviver === "function" ? applyReviver(reviver, { "": res }, "", res) : res;
  }
  /**
   * A JSON representation of the document `contents`.
   *
   * @param jsonArg Used by `JSON.stringify` to indicate the array index or
   *   property name.
   */
  toJSON(jsonArg, onAnchor) {
    return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
  }
  /** A YAML representation of the document. */
  toString(options = {}) {
    if (this.errors.length > 0)
      throw new Error("Document with errors cannot be stringified");
    if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
      const s = JSON.stringify(options.indent);
      throw new Error(`"indent" option must be a positive integer, not ${s}`);
    }
    return stringifyDocument(this, options);
  }
};
function assertCollection(contents) {
  if (isCollection(contents))
    return true;
  throw new Error("Expected a YAML collection as document contents");
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/errors.js
var YAMLError = class extends Error {
  constructor(name, pos, code, message) {
    super();
    this.name = name;
    this.code = code;
    this.message = message;
    this.pos = pos;
  }
};
var YAMLParseError = class extends YAMLError {
  constructor(pos, code, message) {
    super("YAMLParseError", pos, code, message);
  }
};
var YAMLWarning = class extends YAMLError {
  constructor(pos, code, message) {
    super("YAMLWarning", pos, code, message);
  }
};
var prettifyError = (src, lc) => (error) => {
  if (error.pos[0] === -1)
    return;
  error.linePos = error.pos.map((pos) => lc.linePos(pos));
  const { line, col } = error.linePos[0];
  error.message += ` at line ${line}, column ${col}`;
  let ci = col - 1;
  let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
  if (ci >= 60 && lineStr.length > 80) {
    const trimStart = Math.min(ci - 39, lineStr.length - 79);
    lineStr = "\u2026" + lineStr.substring(trimStart);
    ci -= trimStart - 1;
  }
  if (lineStr.length > 80)
    lineStr = lineStr.substring(0, 79) + "\u2026";
  if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
    let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
    if (prev.length > 80)
      prev = prev.substring(0, 79) + "\u2026\n";
    lineStr = prev + lineStr;
  }
  if (/[^ ]/.test(lineStr)) {
    let count = 1;
    const end = error.linePos[1];
    if (end?.line === line && end.col > col) {
      count = Math.max(1, Math.min(end.col - col, 80 - ci));
    }
    const pointer = " ".repeat(ci) + "^".repeat(count);
    error.message += `:

${lineStr}
${pointer}
`;
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-props.js
function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
  let spaceBefore = false;
  let atNewline = startOnNewline;
  let hasSpace = startOnNewline;
  let comment = "";
  let commentSep = "";
  let hasNewline = false;
  let reqSpace = false;
  let tab = null;
  let anchor = null;
  let tag = null;
  let newlineAfterProp = null;
  let comma = null;
  let found = null;
  let start = null;
  for (const token of tokens) {
    if (reqSpace) {
      if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
        onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      reqSpace = false;
    }
    if (tab) {
      if (atNewline && token.type !== "comment" && token.type !== "newline") {
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      }
      tab = null;
    }
    switch (token.type) {
      case "space":
        if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
          tab = token;
        }
        hasSpace = true;
        break;
      case "comment": {
        if (!hasSpace)
          onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
        const cb = token.source.substring(1) || " ";
        if (!comment)
          comment = cb;
        else
          comment += commentSep + cb;
        commentSep = "";
        atNewline = false;
        break;
      }
      case "newline":
        if (atNewline) {
          if (comment)
            comment += token.source;
          else if (!found || indicator !== "seq-item-ind")
            spaceBefore = true;
        } else
          commentSep += token.source;
        atNewline = true;
        hasNewline = true;
        if (anchor || tag)
          newlineAfterProp = token;
        hasSpace = true;
        break;
      case "anchor":
        if (anchor)
          onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
        if (token.source.endsWith(":"))
          onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
        anchor = token;
        start ?? (start = token.offset);
        atNewline = false;
        hasSpace = false;
        reqSpace = true;
        break;
      case "tag": {
        if (tag)
          onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
        tag = token;
        start ?? (start = token.offset);
        atNewline = false;
        hasSpace = false;
        reqSpace = true;
        break;
      }
      case indicator:
        if (anchor || tag)
          onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
        if (found)
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
        found = token;
        atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
        hasSpace = false;
        break;
      case "comma":
        if (flow) {
          if (comma)
            onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
          comma = token;
          atNewline = false;
          hasSpace = false;
          break;
        }
      // else fallthrough
      default:
        onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
        atNewline = false;
        hasSpace = false;
    }
  }
  const last = tokens[tokens.length - 1];
  const end = last ? last.offset + last.source.length : offset;
  if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
    onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
  }
  if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
    onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
  return {
    comma,
    found,
    spaceBefore,
    comment,
    hasNewline,
    anchor,
    tag,
    newlineAfterProp,
    end,
    start: start ?? end
  };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-contains-newline.js
function containsNewline(key) {
  if (!key)
    return null;
  switch (key.type) {
    case "alias":
    case "scalar":
    case "double-quoted-scalar":
    case "single-quoted-scalar":
      if (key.source.includes("\n"))
        return true;
      if (key.end) {
        for (const st of key.end)
          if (st.type === "newline")
            return true;
      }
      return false;
    case "flow-collection":
      for (const it of key.items) {
        for (const st of it.start)
          if (st.type === "newline")
            return true;
        if (it.sep) {
          for (const st of it.sep)
            if (st.type === "newline")
              return true;
        }
        if (containsNewline(it.key) || containsNewline(it.value))
          return true;
      }
      return false;
    default:
      return true;
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-flow-indent-check.js
function flowIndentCheck(indent, fc, onError) {
  if (fc?.type === "flow-collection") {
    const end = fc.end[0];
    if (end.indent === indent && (end.source === "]" || end.source === "}") && containsNewline(fc)) {
      const msg = "Flow end indicator should be more indented than parent";
      onError(end, "BAD_INDENT", msg, true);
    }
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-map-includes.js
function mapIncludes(ctx, items, search) {
  const { uniqueKeys } = ctx.options;
  if (uniqueKeys === false)
    return false;
  const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || isScalar(a) && isScalar(b) && a.value === b.value;
  return items.some((pair) => isEqual(pair.key, search));
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-map.js
var startColMsg = "All mapping items must start at the same column";
function resolveBlockMap({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bm, onError, tag) {
  const NodeClass = tag?.nodeClass ?? YAMLMap;
  const map2 = new NodeClass(ctx.schema);
  if (ctx.atRoot)
    ctx.atRoot = false;
  let offset = bm.offset;
  let commentEnd = null;
  for (const collItem of bm.items) {
    const { start, key, sep, value } = collItem;
    const keyProps = resolveProps(start, {
      indicator: "explicit-key-ind",
      next: key ?? sep?.[0],
      offset,
      onError,
      parentIndent: bm.indent,
      startOnNewline: true
    });
    const implicitKey = !keyProps.found;
    if (implicitKey) {
      if (key) {
        if (key.type === "block-seq")
          onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
        else if ("indent" in key && key.indent !== bm.indent)
          onError(offset, "BAD_INDENT", startColMsg);
      }
      if (!keyProps.anchor && !keyProps.tag && !sep) {
        commentEnd = keyProps.end;
        if (keyProps.comment) {
          if (map2.comment)
            map2.comment += "\n" + keyProps.comment;
          else
            map2.comment = keyProps.comment;
        }
        continue;
      }
      if (keyProps.newlineAfterProp || containsNewline(key)) {
        onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
      }
    } else if (keyProps.found?.indent !== bm.indent) {
      onError(offset, "BAD_INDENT", startColMsg);
    }
    ctx.atKey = true;
    const keyStart = keyProps.end;
    const keyNode = key ? composeNode2(ctx, key, keyProps, onError) : composeEmptyNode2(ctx, keyStart, start, null, keyProps, onError);
    if (ctx.schema.compat)
      flowIndentCheck(bm.indent, key, onError);
    ctx.atKey = false;
    if (mapIncludes(ctx, map2.items, keyNode))
      onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
    const valueProps = resolveProps(sep ?? [], {
      indicator: "map-value-ind",
      next: value,
      offset: keyNode.range[2],
      onError,
      parentIndent: bm.indent,
      startOnNewline: !key || key.type === "block-scalar"
    });
    offset = valueProps.end;
    if (valueProps.found) {
      if (implicitKey) {
        if (value?.type === "block-map" && !valueProps.hasNewline)
          onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
        if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
          onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
      }
      const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : composeEmptyNode2(ctx, offset, sep, null, valueProps, onError);
      if (ctx.schema.compat)
        flowIndentCheck(bm.indent, value, onError);
      offset = valueNode.range[2];
      const pair = new Pair(keyNode, valueNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      map2.items.push(pair);
    } else {
      if (implicitKey)
        onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
      if (valueProps.comment) {
        if (keyNode.comment)
          keyNode.comment += "\n" + valueProps.comment;
        else
          keyNode.comment = valueProps.comment;
      }
      const pair = new Pair(keyNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      map2.items.push(pair);
    }
  }
  if (commentEnd && commentEnd < offset)
    onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
  map2.range = [bm.offset, offset, commentEnd ?? offset];
  return map2;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-seq.js
function resolveBlockSeq({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, bs, onError, tag) {
  const NodeClass = tag?.nodeClass ?? YAMLSeq;
  const seq2 = new NodeClass(ctx.schema);
  if (ctx.atRoot)
    ctx.atRoot = false;
  if (ctx.atKey)
    ctx.atKey = false;
  let offset = bs.offset;
  let commentEnd = null;
  for (const { start, value } of bs.items) {
    const props = resolveProps(start, {
      indicator: "seq-item-ind",
      next: value,
      offset,
      onError,
      parentIndent: bs.indent,
      startOnNewline: true
    });
    if (!props.found) {
      if (props.anchor || props.tag || value) {
        if (value?.type === "block-seq")
          onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
        else
          onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
      } else {
        commentEnd = props.end;
        if (props.comment)
          seq2.comment = props.comment;
        continue;
      }
    }
    const node = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, start, null, props, onError);
    if (ctx.schema.compat)
      flowIndentCheck(bs.indent, value, onError);
    offset = node.range[2];
    seq2.items.push(node);
  }
  seq2.range = [bs.offset, offset, commentEnd ?? offset];
  return seq2;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-end.js
function resolveEnd(end, offset, reqSpace, onError) {
  let comment = "";
  if (end) {
    let hasSpace = false;
    let sep = "";
    for (const token of end) {
      const { source, type } = token;
      switch (type) {
        case "space":
          hasSpace = true;
          break;
        case "comment": {
          if (reqSpace && !hasSpace)
            onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
          const cb = source.substring(1) || " ";
          if (!comment)
            comment = cb;
          else
            comment += sep + cb;
          sep = "";
          break;
        }
        case "newline":
          if (comment)
            sep += source;
          hasSpace = true;
          break;
        default:
          onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
      }
      offset += source.length;
    }
  }
  return { comment, offset };
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-flow-collection.js
var blockMsg = "Block collections are not allowed within flow collections";
var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
function resolveFlowCollection({ composeNode: composeNode2, composeEmptyNode: composeEmptyNode2 }, ctx, fc, onError, tag) {
  const isMap2 = fc.start.source === "{";
  const fcName = isMap2 ? "flow map" : "flow sequence";
  const NodeClass = tag?.nodeClass ?? (isMap2 ? YAMLMap : YAMLSeq);
  const coll = new NodeClass(ctx.schema);
  coll.flow = true;
  const atRoot = ctx.atRoot;
  if (atRoot)
    ctx.atRoot = false;
  if (ctx.atKey)
    ctx.atKey = false;
  let offset = fc.offset + fc.start.source.length;
  for (let i = 0; i < fc.items.length; ++i) {
    const collItem = fc.items[i];
    const { start, key, sep, value } = collItem;
    const props = resolveProps(start, {
      flow: fcName,
      indicator: "explicit-key-ind",
      next: key ?? sep?.[0],
      offset,
      onError,
      parentIndent: fc.indent,
      startOnNewline: false
    });
    if (!props.found) {
      if (!props.anchor && !props.tag && !sep && !value) {
        if (i === 0 && props.comma)
          onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        else if (i < fc.items.length - 1)
          onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
        if (props.comment) {
          if (coll.comment)
            coll.comment += "\n" + props.comment;
          else
            coll.comment = props.comment;
        }
        offset = props.end;
        continue;
      }
      if (!isMap2 && ctx.options.strict && containsNewline(key))
        onError(
          key,
          // checked by containsNewline()
          "MULTILINE_IMPLICIT_KEY",
          "Implicit keys of flow sequence pairs need to be on a single line"
        );
    }
    if (i === 0) {
      if (props.comma)
        onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
    } else {
      if (!props.comma)
        onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
      if (props.comment) {
        let prevItemComment = "";
        loop: for (const st of start) {
          switch (st.type) {
            case "comma":
            case "space":
              break;
            case "comment":
              prevItemComment = st.source.substring(1);
              break loop;
            default:
              break loop;
          }
        }
        if (prevItemComment) {
          let prev = coll.items[coll.items.length - 1];
          if (isPair(prev))
            prev = prev.value ?? prev.key;
          if (prev.comment)
            prev.comment += "\n" + prevItemComment;
          else
            prev.comment = prevItemComment;
          props.comment = props.comment.substring(prevItemComment.length + 1);
        }
      }
    }
    if (!isMap2 && !sep && !props.found) {
      const valueNode = value ? composeNode2(ctx, value, props, onError) : composeEmptyNode2(ctx, props.end, sep, null, props, onError);
      coll.items.push(valueNode);
      offset = valueNode.range[2];
      if (isBlock(value))
        onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
    } else {
      ctx.atKey = true;
      const keyStart = props.end;
      const keyNode = key ? composeNode2(ctx, key, props, onError) : composeEmptyNode2(ctx, keyStart, start, null, props, onError);
      if (isBlock(key))
        onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
      ctx.atKey = false;
      const valueProps = resolveProps(sep ?? [], {
        flow: fcName,
        indicator: "map-value-ind",
        next: value,
        offset: keyNode.range[2],
        onError,
        parentIndent: fc.indent,
        startOnNewline: false
      });
      if (valueProps.found) {
        if (!isMap2 && !props.found && ctx.options.strict) {
          if (sep)
            for (const st of sep) {
              if (st === valueProps.found)
                break;
              if (st.type === "newline") {
                onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                break;
              }
            }
          if (props.start < valueProps.found.offset - 1024)
            onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
        }
      } else if (value) {
        if ("source" in value && value.source?.[0] === ":")
          onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
        else
          onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
      }
      const valueNode = value ? composeNode2(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode2(ctx, valueProps.end, sep, null, valueProps, onError) : null;
      if (valueNode) {
        if (isBlock(value))
          onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
      } else if (valueProps.comment) {
        if (keyNode.comment)
          keyNode.comment += "\n" + valueProps.comment;
        else
          keyNode.comment = valueProps.comment;
      }
      const pair = new Pair(keyNode, valueNode);
      if (ctx.options.keepSourceTokens)
        pair.srcToken = collItem;
      if (isMap2) {
        const map2 = coll;
        if (mapIncludes(ctx, map2.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        map2.items.push(pair);
      } else {
        const map2 = new YAMLMap(ctx.schema);
        map2.flow = true;
        map2.items.push(pair);
        const endRange = (valueNode ?? keyNode).range;
        map2.range = [keyNode.range[0], endRange[1], endRange[2]];
        coll.items.push(map2);
      }
      offset = valueNode ? valueNode.range[2] : valueProps.end;
    }
  }
  const expectedEnd = isMap2 ? "}" : "]";
  const [ce, ...ee] = fc.end;
  let cePos = offset;
  if (ce?.source === expectedEnd)
    cePos = ce.offset + ce.source.length;
  else {
    const name = fcName[0].toUpperCase() + fcName.substring(1);
    const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
    onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
    if (ce && ce.source.length !== 1)
      ee.unshift(ce);
  }
  if (ee.length > 0) {
    const end = resolveEnd(ee, cePos, ctx.options.strict, onError);
    if (end.comment) {
      if (coll.comment)
        coll.comment += "\n" + end.comment;
      else
        coll.comment = end.comment;
    }
    coll.range = [fc.offset, cePos, end.offset];
  } else {
    coll.range = [fc.offset, cePos, cePos];
  }
  return coll;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-collection.js
function resolveCollection(CN2, ctx, token, onError, tagName, tag) {
  const coll = token.type === "block-map" ? resolveBlockMap(CN2, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq(CN2, ctx, token, onError, tag) : resolveFlowCollection(CN2, ctx, token, onError, tag);
  const Coll = coll.constructor;
  if (tagName === "!" || tagName === Coll.tagName) {
    coll.tag = Coll.tagName;
    return coll;
  }
  if (tagName)
    coll.tag = tagName;
  return coll;
}
function composeCollection(CN2, ctx, token, props, onError) {
  const tagToken = props.tag;
  const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
  if (token.type === "block-seq") {
    const { anchor, newlineAfterProp: nl } = props;
    const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
    if (lastProp && (!nl || nl.offset < lastProp.offset)) {
      const message = "Missing newline after block sequence props";
      onError(lastProp, "MISSING_CHAR", message);
    }
  }
  const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
  if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.tagName && expType === "seq") {
    return resolveCollection(CN2, ctx, token, onError, tagName);
  }
  let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
  if (!tag) {
    const kt = ctx.schema.knownTags[tagName];
    if (kt?.collection === expType) {
      ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
      tag = kt;
    } else {
      if (kt) {
        onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
      } else {
        onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
      }
      return resolveCollection(CN2, ctx, token, onError, tagName);
    }
  }
  const coll = resolveCollection(CN2, ctx, token, onError, tagName, tag);
  const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
  const node = isNode(res) ? res : new Scalar(res);
  node.range = coll.range;
  node.tag = tagName;
  if (tag?.format)
    node.format = tag.format;
  return node;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-block-scalar.js
function resolveBlockScalar(ctx, scalar, onError) {
  const start = scalar.offset;
  const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
  if (!header)
    return { value: "", type: null, comment: "", range: [start, start, start] };
  const type = header.mode === ">" ? Scalar.BLOCK_FOLDED : Scalar.BLOCK_LITERAL;
  const lines = scalar.source ? splitLines(scalar.source) : [];
  let chompStart = lines.length;
  for (let i = lines.length - 1; i >= 0; --i) {
    const content = lines[i][1];
    if (content === "" || content === "\r")
      chompStart = i;
    else
      break;
  }
  if (chompStart === 0) {
    const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
    let end2 = start + header.length;
    if (scalar.source)
      end2 += scalar.source.length;
    return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
  }
  let trimIndent = scalar.indent + header.indent;
  let offset = scalar.offset + header.length;
  let contentStart = 0;
  for (let i = 0; i < chompStart; ++i) {
    const [indent, content] = lines[i];
    if (content === "" || content === "\r") {
      if (header.indent === 0 && indent.length > trimIndent)
        trimIndent = indent.length;
    } else {
      if (indent.length < trimIndent) {
        const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
        onError(offset + indent.length, "MISSING_CHAR", message);
      }
      if (header.indent === 0)
        trimIndent = indent.length;
      contentStart = i;
      if (trimIndent === 0 && !ctx.atRoot) {
        const message = "Block scalar values in collections must be indented";
        onError(offset, "BAD_INDENT", message);
      }
      break;
    }
    offset += indent.length + content.length + 1;
  }
  for (let i = lines.length - 1; i >= chompStart; --i) {
    if (lines[i][0].length > trimIndent)
      chompStart = i + 1;
  }
  let value = "";
  let sep = "";
  let prevMoreIndented = false;
  for (let i = 0; i < contentStart; ++i)
    value += lines[i][0].slice(trimIndent) + "\n";
  for (let i = contentStart; i < chompStart; ++i) {
    let [indent, content] = lines[i];
    offset += indent.length + content.length + 1;
    const crlf = content[content.length - 1] === "\r";
    if (crlf)
      content = content.slice(0, -1);
    if (content && indent.length < trimIndent) {
      const src = header.indent ? "explicit indentation indicator" : "first line";
      const message = `Block scalar lines must not be less indented than their ${src}`;
      onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
      indent = "";
    }
    if (type === Scalar.BLOCK_LITERAL) {
      value += sep + indent.slice(trimIndent) + content;
      sep = "\n";
    } else if (indent.length > trimIndent || content[0] === "	") {
      if (sep === " ")
        sep = "\n";
      else if (!prevMoreIndented && sep === "\n")
        sep = "\n\n";
      value += sep + indent.slice(trimIndent) + content;
      sep = "\n";
      prevMoreIndented = true;
    } else if (content === "") {
      if (sep === "\n")
        value += "\n";
      else
        sep = "\n";
    } else {
      value += sep + content;
      sep = " ";
      prevMoreIndented = false;
    }
  }
  switch (header.chomp) {
    case "-":
      break;
    case "+":
      for (let i = chompStart; i < lines.length; ++i)
        value += "\n" + lines[i][0].slice(trimIndent);
      if (value[value.length - 1] !== "\n")
        value += "\n";
      break;
    default:
      value += "\n";
  }
  const end = start + header.length + scalar.source.length;
  return { value, type, comment: header.comment, range: [start, end, end] };
}
function parseBlockScalarHeader({ offset, props }, strict, onError) {
  if (props[0].type !== "block-scalar-header") {
    onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
    return null;
  }
  const { source } = props[0];
  const mode = source[0];
  let indent = 0;
  let chomp = "";
  let error = -1;
  for (let i = 1; i < source.length; ++i) {
    const ch = source[i];
    if (!chomp && (ch === "-" || ch === "+"))
      chomp = ch;
    else {
      const n = Number(ch);
      if (!indent && n)
        indent = n;
      else if (error === -1)
        error = offset + i;
    }
  }
  if (error !== -1)
    onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
  let hasSpace = false;
  let comment = "";
  let length = source.length;
  for (let i = 1; i < props.length; ++i) {
    const token = props[i];
    switch (token.type) {
      case "space":
        hasSpace = true;
      // fallthrough
      case "newline":
        length += token.source.length;
        break;
      case "comment":
        if (strict && !hasSpace) {
          const message = "Comments must be separated from other tokens by white space characters";
          onError(token, "MISSING_CHAR", message);
        }
        length += token.source.length;
        comment = token.source.substring(1);
        break;
      case "error":
        onError(token, "UNEXPECTED_TOKEN", token.message);
        length += token.source.length;
        break;
      /* istanbul ignore next should not happen */
      default: {
        const message = `Unexpected token in block scalar header: ${token.type}`;
        onError(token, "UNEXPECTED_TOKEN", message);
        const ts = token.source;
        if (ts && typeof ts === "string")
          length += ts.length;
      }
    }
  }
  return { mode, indent, chomp, comment, length };
}
function splitLines(source) {
  const split = source.split(/\n( *)/);
  const first = split[0];
  const m = first.match(/^( *)/);
  const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
  const lines = [line0];
  for (let i = 1; i < split.length; i += 2)
    lines.push([split[i], split[i + 1]]);
  return lines;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/resolve-flow-scalar.js
function resolveFlowScalar(scalar, strict, onError) {
  const { offset, type, source, end } = scalar;
  let _type;
  let value;
  const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
  switch (type) {
    case "scalar":
      _type = Scalar.PLAIN;
      value = plainValue(source, _onError);
      break;
    case "single-quoted-scalar":
      _type = Scalar.QUOTE_SINGLE;
      value = singleQuotedValue(source, _onError);
      break;
    case "double-quoted-scalar":
      _type = Scalar.QUOTE_DOUBLE;
      value = doubleQuotedValue(source, _onError);
      break;
    /* istanbul ignore next should not happen */
    default:
      onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
      return {
        value: "",
        type: null,
        comment: "",
        range: [offset, offset + source.length, offset + source.length]
      };
  }
  const valueEnd = offset + source.length;
  const re = resolveEnd(end, valueEnd, strict, onError);
  return {
    value,
    type: _type,
    comment: re.comment,
    range: [offset, valueEnd, re.offset]
  };
}
function plainValue(source, onError) {
  let badChar = "";
  switch (source[0]) {
    /* istanbul ignore next should not happen */
    case "	":
      badChar = "a tab character";
      break;
    case ",":
      badChar = "flow indicator character ,";
      break;
    case "%":
      badChar = "directive indicator character %";
      break;
    case "|":
    case ">": {
      badChar = `block scalar indicator ${source[0]}`;
      break;
    }
    case "@":
    case "`": {
      badChar = `reserved character ${source[0]}`;
      break;
    }
  }
  if (badChar)
    onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
  return unfoldLines(source);
}
function singleQuotedValue(source, onError) {
  if (source[source.length - 1] !== "'" || source.length === 1)
    onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
  return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
}
function unfoldLines(source) {
  const line = /(.*?)\r?\n/sy;
  let match = line.exec(source);
  if (!match)
    return source;
  let trimEnd, trimBoth;
  try {
    trimEnd = new RegExp("(?<![ 	])[ 	]+$");
    trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
  } catch {
    trimEnd = /[ \t]+$/;
    trimBoth = /^[ \t]+|[ \t]+$/g;
  }
  let res = match[1].replace(trimEnd, "");
  let sep = " ";
  let pos = line.lastIndex;
  while (match = line.exec(source)) {
    const lm = match[1].replace(trimBoth, "");
    if (lm === "") {
      if (sep === "\n")
        res += sep;
      else
        sep = "\n";
    } else {
      res += sep + lm;
      sep = " ";
    }
    pos = line.lastIndex;
  }
  const last = /[ \t]*(.*)/sy;
  last.lastIndex = pos;
  match = last.exec(source);
  return res + sep + (match?.[1] ?? "");
}
function doubleQuotedValue(source, onError) {
  let res = "";
  for (let i = 1; i < source.length - 1; ++i) {
    const ch = source[i];
    if (ch === "\r" && source[i + 1] === "\n")
      continue;
    if (ch === "\n") {
      const { fold, offset } = foldNewline(source, i);
      res += fold;
      i = offset;
    } else if (ch === "\\") {
      let next = source[++i];
      const cc = escapeCodes[next];
      if (cc)
        res += cc;
      else if (next === "\n") {
        next = source[i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
      } else if (next === "\r" && source[i + 1] === "\n") {
        next = source[++i + 1];
        while (next === " " || next === "	")
          next = source[++i + 1];
      } else if (next === "x" || next === "u" || next === "U") {
        const length = next === "x" ? 2 : next === "u" ? 4 : 8;
        res += parseCharCode(source, i + 1, length, onError);
        i += length;
      } else {
        const raw = source.substr(i - 1, 2);
        onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        res += raw;
      }
    } else if (ch === " " || ch === "	") {
      const wsStart = i;
      let next = source[i + 1];
      while (next === " " || next === "	")
        next = source[++i + 1];
      if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
        res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
    } else {
      res += ch;
    }
  }
  if (source[source.length - 1] !== '"' || source.length === 1)
    onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
  return res;
}
function foldNewline(source, offset) {
  let fold = "";
  let ch = source[offset + 1];
  while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
    if (ch === "\r" && source[offset + 2] !== "\n")
      break;
    if (ch === "\n")
      fold += "\n";
    offset += 1;
    ch = source[offset + 1];
  }
  if (!fold)
    fold = " ";
  return { fold, offset };
}
var escapeCodes = {
  "0": "\0",
  // null character
  a: "\x07",
  // bell character
  b: "\b",
  // backspace
  e: "\x1B",
  // escape character
  f: "\f",
  // form feed
  n: "\n",
  // line feed
  r: "\r",
  // carriage return
  t: "	",
  // horizontal tab
  v: "\v",
  // vertical tab
  N: "\x85",
  // Unicode next line
  _: "\xA0",
  // Unicode non-breaking space
  L: "\u2028",
  // Unicode line separator
  P: "\u2029",
  // Unicode paragraph separator
  " ": " ",
  '"': '"',
  "/": "/",
  "\\": "\\",
  "	": "	"
};
function parseCharCode(source, offset, length, onError) {
  const cc = source.substr(offset, length);
  const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
  const code = ok ? parseInt(cc, 16) : NaN;
  try {
    return String.fromCodePoint(code);
  } catch {
    const raw = source.substr(offset - 2, length + 2);
    onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
    return raw;
  }
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-scalar.js
function composeScalar(ctx, token, tagToken, onError) {
  const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar(ctx, token, onError) : resolveFlowScalar(token, ctx.options.strict, onError);
  const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
  let tag;
  if (ctx.options.stringKeys && ctx.atKey) {
    tag = ctx.schema[SCALAR];
  } else if (tagName)
    tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
  else if (token.type === "scalar")
    tag = findScalarTagByTest(ctx, value, token, onError);
  else
    tag = ctx.schema[SCALAR];
  let scalar;
  try {
    const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
    scalar = isScalar(res) ? res : new Scalar(res);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
    scalar = new Scalar(value);
  }
  scalar.range = range;
  scalar.source = value;
  if (type)
    scalar.type = type;
  if (tagName)
    scalar.tag = tagName;
  if (tag.format)
    scalar.format = tag.format;
  if (comment)
    scalar.comment = comment;
  return scalar;
}
function findScalarTagByName(schema4, value, tagName, tagToken, onError) {
  if (tagName === "!")
    return schema4[SCALAR];
  const matchWithTest = [];
  for (const tag of schema4.tags) {
    if (!tag.collection && tag.tag === tagName) {
      if (tag.default && tag.test)
        matchWithTest.push(tag);
      else
        return tag;
    }
  }
  for (const tag of matchWithTest)
    if (tag.test?.test(value))
      return tag;
  const kt = schema4.knownTags[tagName];
  if (kt && !kt.collection) {
    schema4.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
    return kt;
  }
  onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
  return schema4[SCALAR];
}
function findScalarTagByTest({ atKey, directives, schema: schema4 }, value, token, onError) {
  const tag = schema4.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema4[SCALAR];
  if (schema4.compat) {
    const compat = schema4.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema4[SCALAR];
    if (tag.tag !== compat.tag) {
      const ts = directives.tagString(tag.tag);
      const cs = directives.tagString(compat.tag);
      const msg = `Value may be parsed as either ${ts} or ${cs}`;
      onError(token, "TAG_RESOLVE_FAILED", msg, true);
    }
  }
  return tag;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/util-empty-scalar-position.js
function emptyScalarPosition(offset, before, pos) {
  if (before) {
    pos ?? (pos = before.length);
    for (let i = pos - 1; i >= 0; --i) {
      let st = before[i];
      switch (st.type) {
        case "space":
        case "comment":
        case "newline":
          offset -= st.source.length;
          continue;
      }
      st = before[++i];
      while (st?.type === "space") {
        offset += st.source.length;
        st = before[++i];
      }
      break;
    }
  }
  return offset;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-node.js
var CN = { composeNode, composeEmptyNode };
function composeNode(ctx, token, props, onError) {
  const atKey = ctx.atKey;
  const { spaceBefore, comment, anchor, tag } = props;
  let node;
  let isSrcToken = true;
  switch (token.type) {
    case "alias":
      node = composeAlias(ctx, token, onError);
      if (anchor || tag)
        onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
      break;
    case "scalar":
    case "single-quoted-scalar":
    case "double-quoted-scalar":
    case "block-scalar":
      node = composeScalar(ctx, token, tag, onError);
      if (anchor)
        node.anchor = anchor.source.substring(1);
      break;
    case "block-map":
    case "block-seq":
    case "flow-collection":
      try {
        node = composeCollection(CN, ctx, token, props, onError);
        if (anchor)
          node.anchor = anchor.source.substring(1);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        onError(token, "RESOURCE_EXHAUSTION", message);
      }
      break;
    default: {
      const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
      onError(token, "UNEXPECTED_TOKEN", message);
      isSrcToken = false;
    }
  }
  node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
  if (anchor && node.anchor === "")
    onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
  if (atKey && ctx.options.stringKeys && (!isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
    const msg = "With stringKeys, all keys must be strings";
    onError(tag ?? token, "NON_STRING_KEY", msg);
  }
  if (spaceBefore)
    node.spaceBefore = true;
  if (comment) {
    if (token.type === "scalar" && token.source === "")
      node.comment = comment;
    else
      node.commentBefore = comment;
  }
  if (ctx.options.keepSourceTokens && isSrcToken)
    node.srcToken = token;
  return node;
}
function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
  const token = {
    type: "scalar",
    offset: emptyScalarPosition(offset, before, pos),
    indent: -1,
    source: ""
  };
  const node = composeScalar(ctx, token, tag, onError);
  if (anchor) {
    node.anchor = anchor.source.substring(1);
    if (node.anchor === "")
      onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
  }
  if (spaceBefore)
    node.spaceBefore = true;
  if (comment) {
    node.comment = comment;
    node.range[2] = end;
  }
  return node;
}
function composeAlias({ options }, { offset, source, end }, onError) {
  const alias = new Alias(source.substring(1));
  if (alias.source === "")
    onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
  if (alias.source.endsWith(":"))
    onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
  const valueEnd = offset + source.length;
  const re = resolveEnd(end, valueEnd, options.strict, onError);
  alias.range = [offset, valueEnd, re.offset];
  if (re.comment)
    alias.comment = re.comment;
  return alias;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/compose-doc.js
function composeDoc(options, directives, { offset, start, value, end }, onError) {
  const opts = Object.assign({ _directives: directives }, options);
  const doc = new Document(void 0, opts);
  const ctx = {
    atKey: false,
    atRoot: true,
    directives: doc.directives,
    options: doc.options,
    schema: doc.schema
  };
  const props = resolveProps(start, {
    indicator: "doc-start",
    next: value ?? end?.[0],
    offset,
    onError,
    parentIndent: 0,
    startOnNewline: true
  });
  if (props.found) {
    doc.directives.docStart = true;
    if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
      onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
  }
  doc.contents = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
  const contentEnd = doc.contents.range[2];
  const re = resolveEnd(end, contentEnd, false, onError);
  if (re.comment)
    doc.comment = re.comment;
  doc.range = [offset, contentEnd, re.offset];
  return doc;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/compose/composer.js
function getErrorPos(src) {
  if (typeof src === "number")
    return [src, src + 1];
  if (Array.isArray(src))
    return src.length === 2 ? src : [src[0], src[1]];
  const { offset, source } = src;
  return [offset, offset + (typeof source === "string" ? source.length : 1)];
}
function parsePrelude(prelude) {
  let comment = "";
  let atComment = false;
  let afterEmptyLine = false;
  for (let i = 0; i < prelude.length; ++i) {
    const source = prelude[i];
    switch (source[0]) {
      case "#":
        comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
        atComment = true;
        afterEmptyLine = false;
        break;
      case "%":
        if (prelude[i + 1]?.[0] !== "#")
          i += 1;
        atComment = false;
        break;
      default:
        if (!atComment)
          afterEmptyLine = true;
        atComment = false;
    }
  }
  return { comment, afterEmptyLine };
}
var Composer = class {
  constructor(options = {}) {
    this.doc = null;
    this.atDirectives = false;
    this.prelude = [];
    this.errors = [];
    this.warnings = [];
    this.onError = (source, code, message, warning) => {
      const pos = getErrorPos(source);
      if (warning)
        this.warnings.push(new YAMLWarning(pos, code, message));
      else
        this.errors.push(new YAMLParseError(pos, code, message));
    };
    this.directives = new Directives({ version: options.version || "1.2" });
    this.options = options;
  }
  decorate(doc, afterDoc) {
    const { comment, afterEmptyLine } = parsePrelude(this.prelude);
    if (comment) {
      const dc = doc.contents;
      if (afterDoc) {
        doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
      } else if (afterEmptyLine || doc.directives.docStart || !dc) {
        doc.commentBefore = comment;
      } else if (isCollection(dc) && !dc.flow && dc.items.length > 0) {
        let it = dc.items[0];
        if (isPair(it))
          it = it.key;
        const cb = it.commentBefore;
        it.commentBefore = cb ? `${comment}
${cb}` : comment;
      } else {
        const cb = dc.commentBefore;
        dc.commentBefore = cb ? `${comment}
${cb}` : comment;
      }
    }
    if (afterDoc) {
      for (let i = 0; i < this.errors.length; ++i)
        doc.errors.push(this.errors[i]);
      for (let i = 0; i < this.warnings.length; ++i)
        doc.warnings.push(this.warnings[i]);
    } else {
      doc.errors = this.errors;
      doc.warnings = this.warnings;
    }
    this.prelude = [];
    this.errors = [];
    this.warnings = [];
  }
  /**
   * Current stream status information.
   *
   * Mostly useful at the end of input for an empty stream.
   */
  streamInfo() {
    return {
      comment: parsePrelude(this.prelude).comment,
      directives: this.directives,
      errors: this.errors,
      warnings: this.warnings
    };
  }
  /**
   * Compose tokens into documents.
   *
   * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
   * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
   */
  *compose(tokens, forceDoc = false, endOffset = -1) {
    for (const token of tokens)
      yield* this.next(token);
    yield* this.end(forceDoc, endOffset);
  }
  /** Advance the composer by one CST token. */
  *next(token) {
    switch (token.type) {
      case "directive":
        this.directives.add(token.source, (offset, message, warning) => {
          const pos = getErrorPos(token);
          pos[0] += offset;
          this.onError(pos, "BAD_DIRECTIVE", message, warning);
        });
        this.prelude.push(token.source);
        this.atDirectives = true;
        break;
      case "document": {
        const doc = composeDoc(this.options, this.directives, token, this.onError);
        if (this.atDirectives && !doc.directives.docStart)
          this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
        this.decorate(doc, false);
        if (this.doc)
          yield this.doc;
        this.doc = doc;
        this.atDirectives = false;
        break;
      }
      case "byte-order-mark":
      case "space":
        break;
      case "comment":
      case "newline":
        this.prelude.push(token.source);
        break;
      case "error": {
        const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
        const error = new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
        if (this.atDirectives || !this.doc)
          this.errors.push(error);
        else
          this.doc.errors.push(error);
        break;
      }
      case "doc-end": {
        if (!this.doc) {
          const msg = "Unexpected doc-end without preceding document";
          this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
          break;
        }
        this.doc.directives.docEnd = true;
        const end = resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
        this.decorate(this.doc, true);
        if (end.comment) {
          const dc = this.doc.comment;
          this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
        }
        this.doc.range[2] = end.offset;
        break;
      }
      default:
        this.errors.push(new YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
    }
  }
  /**
   * Call at end of input to yield any remaining document.
   *
   * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
   * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
   */
  *end(forceDoc = false, endOffset = -1) {
    if (this.doc) {
      this.decorate(this.doc, true);
      yield this.doc;
      this.doc = null;
    } else if (forceDoc) {
      const opts = Object.assign({ _directives: this.directives }, this.options);
      const doc = new Document(void 0, opts);
      if (this.atDirectives)
        this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
      doc.range = [0, endOffset, endOffset];
      this.decorate(doc, false);
      yield doc;
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/cst-visit.js
var BREAK2 = /* @__PURE__ */ Symbol("break visit");
var SKIP2 = /* @__PURE__ */ Symbol("skip children");
var REMOVE2 = /* @__PURE__ */ Symbol("remove item");
function visit2(cst, visitor) {
  if ("type" in cst && cst.type === "document")
    cst = { start: cst.start, value: cst.value };
  _visit(Object.freeze([]), cst, visitor);
}
visit2.BREAK = BREAK2;
visit2.SKIP = SKIP2;
visit2.REMOVE = REMOVE2;
visit2.itemAtPath = (cst, path) => {
  let item = cst;
  for (const [field, index] of path) {
    const tok = item?.[field];
    if (tok && "items" in tok) {
      item = tok.items[index];
    } else
      return void 0;
  }
  return item;
};
visit2.parentCollection = (cst, path) => {
  const parent = visit2.itemAtPath(cst, path.slice(0, -1));
  const field = path[path.length - 1][0];
  const coll = parent?.[field];
  if (coll && "items" in coll)
    return coll;
  throw new Error("Parent collection not found");
};
function _visit(path, item, visitor) {
  let ctrl = visitor(item, path);
  if (typeof ctrl === "symbol")
    return ctrl;
  for (const field of ["key", "value"]) {
    const token = item[field];
    if (token && "items" in token) {
      for (let i = 0; i < token.items.length; ++i) {
        const ci = _visit(Object.freeze(path.concat([[field, i]])), token.items[i], visitor);
        if (typeof ci === "number")
          i = ci - 1;
        else if (ci === BREAK2)
          return BREAK2;
        else if (ci === REMOVE2) {
          token.items.splice(i, 1);
          i -= 1;
        }
      }
      if (typeof ctrl === "function" && field === "key")
        ctrl = ctrl(item, path);
    }
  }
  return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/cst.js
var BOM = "\uFEFF";
var DOCUMENT = "";
var FLOW_END = "";
var SCALAR2 = "";
function tokenType(source) {
  switch (source) {
    case BOM:
      return "byte-order-mark";
    case DOCUMENT:
      return "doc-mode";
    case FLOW_END:
      return "flow-error-end";
    case SCALAR2:
      return "scalar";
    case "---":
      return "doc-start";
    case "...":
      return "doc-end";
    case "":
    case "\n":
    case "\r\n":
      return "newline";
    case "-":
      return "seq-item-ind";
    case "?":
      return "explicit-key-ind";
    case ":":
      return "map-value-ind";
    case "{":
      return "flow-map-start";
    case "}":
      return "flow-map-end";
    case "[":
      return "flow-seq-start";
    case "]":
      return "flow-seq-end";
    case ",":
      return "comma";
  }
  switch (source[0]) {
    case " ":
    case "	":
      return "space";
    case "#":
      return "comment";
    case "%":
      return "directive-line";
    case "*":
      return "alias";
    case "&":
      return "anchor";
    case "!":
      return "tag";
    case "'":
      return "single-quoted-scalar";
    case '"':
      return "double-quoted-scalar";
    case "|":
    case ">":
      return "block-scalar-header";
  }
  return null;
}

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/lexer.js
function isEmpty(ch) {
  switch (ch) {
    case void 0:
    case " ":
    case "\n":
    case "\r":
    case "	":
      return true;
    default:
      return false;
  }
}
var hexDigits = new Set("0123456789ABCDEFabcdef");
var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
var flowIndicatorChars = new Set(",[]{}");
var invalidAnchorChars = new Set(" ,[]{}\n\r	");
var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
var Lexer = class {
  constructor() {
    this.atEnd = false;
    this.blockScalarIndent = -1;
    this.blockScalarKeep = false;
    this.buffer = "";
    this.flowKey = false;
    this.flowLevel = 0;
    this.indentNext = 0;
    this.indentValue = 0;
    this.lineEndPos = null;
    this.next = null;
    this.pos = 0;
  }
  /**
   * Generate YAML tokens from the `source` string. If `incomplete`,
   * a part of the last line may be left as a buffer for the next call.
   *
   * @returns A generator of lexical tokens
   */
  *lex(source, incomplete = false) {
    if (source) {
      if (typeof source !== "string")
        throw TypeError("source is not a string");
      this.buffer = this.buffer ? this.buffer + source : source;
      this.lineEndPos = null;
    }
    this.atEnd = !incomplete;
    let next = this.next ?? "stream";
    while (next && (incomplete || this.hasChars(1)))
      next = yield* this.parseNext(next);
  }
  atLineEnd() {
    let i = this.pos;
    let ch = this.buffer[i];
    while (ch === " " || ch === "	")
      ch = this.buffer[++i];
    if (!ch || ch === "#" || ch === "\n")
      return true;
    if (ch === "\r")
      return this.buffer[i + 1] === "\n";
    return false;
  }
  charAt(n) {
    return this.buffer[this.pos + n];
  }
  continueScalar(offset) {
    let ch = this.buffer[offset];
    if (this.indentNext > 0) {
      let indent = 0;
      while (ch === " ")
        ch = this.buffer[++indent + offset];
      if (ch === "\r") {
        const next = this.buffer[indent + offset + 1];
        if (next === "\n" || !next && !this.atEnd)
          return offset + indent + 1;
      }
      return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
    }
    if (ch === "-" || ch === ".") {
      const dt = this.buffer.substr(offset, 3);
      if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
        return -1;
    }
    return offset;
  }
  getLine() {
    let end = this.lineEndPos;
    if (typeof end !== "number" || end !== -1 && end < this.pos) {
      end = this.buffer.indexOf("\n", this.pos);
      this.lineEndPos = end;
    }
    if (end === -1)
      return this.atEnd ? this.buffer.substring(this.pos) : null;
    if (this.buffer[end - 1] === "\r")
      end -= 1;
    return this.buffer.substring(this.pos, end);
  }
  hasChars(n) {
    return this.pos + n <= this.buffer.length;
  }
  setNext(state) {
    this.buffer = this.buffer.substring(this.pos);
    this.pos = 0;
    this.lineEndPos = null;
    this.next = state;
    return null;
  }
  peek(n) {
    return this.buffer.substr(this.pos, n);
  }
  *parseNext(next) {
    switch (next) {
      case "stream":
        return yield* this.parseStream();
      case "line-start":
        return yield* this.parseLineStart();
      case "block-start":
        return yield* this.parseBlockStart();
      case "doc":
        return yield* this.parseDocument();
      case "flow":
        return yield* this.parseFlowCollection();
      case "quoted-scalar":
        return yield* this.parseQuotedScalar();
      case "block-scalar":
        return yield* this.parseBlockScalar();
      case "plain-scalar":
        return yield* this.parsePlainScalar();
    }
  }
  *parseStream() {
    let line = this.getLine();
    if (line === null)
      return this.setNext("stream");
    if (line[0] === BOM) {
      yield* this.pushCount(1);
      line = line.substring(1);
    }
    if (line[0] === "%") {
      let dirEnd = line.length;
      let cs = line.indexOf("#");
      while (cs !== -1) {
        const ch = line[cs - 1];
        if (ch === " " || ch === "	") {
          dirEnd = cs - 1;
          break;
        } else {
          cs = line.indexOf("#", cs + 1);
        }
      }
      while (true) {
        const ch = line[dirEnd - 1];
        if (ch === " " || ch === "	")
          dirEnd -= 1;
        else
          break;
      }
      const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
      yield* this.pushCount(line.length - n);
      this.pushNewline();
      return "stream";
    }
    if (this.atLineEnd()) {
      const sp = yield* this.pushSpaces(true);
      yield* this.pushCount(line.length - sp);
      yield* this.pushNewline();
      return "stream";
    }
    yield DOCUMENT;
    return yield* this.parseLineStart();
  }
  *parseLineStart() {
    const ch = this.charAt(0);
    if (!ch && !this.atEnd)
      return this.setNext("line-start");
    if (ch === "-" || ch === ".") {
      if (!this.atEnd && !this.hasChars(4))
        return this.setNext("line-start");
      const s = this.peek(3);
      if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
        yield* this.pushCount(3);
        this.indentValue = 0;
        this.indentNext = 0;
        return s === "---" ? "doc" : "stream";
      }
    }
    this.indentValue = yield* this.pushSpaces(false);
    if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
      this.indentNext = this.indentValue;
    return yield* this.parseBlockStart();
  }
  *parseBlockStart() {
    const [ch0, ch1] = this.peek(2);
    if (!ch1 && !this.atEnd)
      return this.setNext("block-start");
    if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
      const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
      this.indentNext = this.indentValue + 1;
      this.indentValue += n;
      return "block-start";
    }
    return "doc";
  }
  *parseDocument() {
    yield* this.pushSpaces(true);
    const line = this.getLine();
    if (line === null)
      return this.setNext("doc");
    let n = yield* this.pushIndicators();
    switch (line[n]) {
      case "#":
        yield* this.pushCount(line.length - n);
      // fallthrough
      case void 0:
        yield* this.pushNewline();
        return yield* this.parseLineStart();
      case "{":
      case "[":
        yield* this.pushCount(1);
        this.flowKey = false;
        this.flowLevel = 1;
        return "flow";
      case "}":
      case "]":
        yield* this.pushCount(1);
        return "doc";
      case "*":
        yield* this.pushUntil(isNotAnchorChar);
        return "doc";
      case '"':
      case "'":
        return yield* this.parseQuotedScalar();
      case "|":
      case ">":
        n += yield* this.parseBlockScalarHeader();
        n += yield* this.pushSpaces(true);
        yield* this.pushCount(line.length - n);
        yield* this.pushNewline();
        return yield* this.parseBlockScalar();
      default:
        return yield* this.parsePlainScalar();
    }
  }
  *parseFlowCollection() {
    let nl, sp;
    let indent = -1;
    do {
      nl = yield* this.pushNewline();
      if (nl > 0) {
        sp = yield* this.pushSpaces(false);
        this.indentValue = indent = sp;
      } else {
        sp = 0;
      }
      sp += yield* this.pushSpaces(true);
    } while (nl + sp > 0);
    const line = this.getLine();
    if (line === null)
      return this.setNext("flow");
    if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
      const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
      if (!atFlowEndMarker) {
        this.flowLevel = 0;
        yield FLOW_END;
        return yield* this.parseLineStart();
      }
    }
    let n = 0;
    while (line[n] === ",") {
      n += yield* this.pushCount(1);
      n += yield* this.pushSpaces(true);
      this.flowKey = false;
    }
    n += yield* this.pushIndicators();
    switch (line[n]) {
      case void 0:
        return "flow";
      case "#":
        yield* this.pushCount(line.length - n);
        return "flow";
      case "{":
      case "[":
        yield* this.pushCount(1);
        this.flowKey = false;
        this.flowLevel += 1;
        return "flow";
      case "}":
      case "]":
        yield* this.pushCount(1);
        this.flowKey = true;
        this.flowLevel -= 1;
        return this.flowLevel ? "flow" : "doc";
      case "*":
        yield* this.pushUntil(isNotAnchorChar);
        return "flow";
      case '"':
      case "'":
        this.flowKey = true;
        return yield* this.parseQuotedScalar();
      case ":": {
        const next = this.charAt(1);
        if (this.flowKey || isEmpty(next) || next === ",") {
          this.flowKey = false;
          yield* this.pushCount(1);
          yield* this.pushSpaces(true);
          return "flow";
        }
      }
      // fallthrough
      default:
        this.flowKey = false;
        return yield* this.parsePlainScalar();
    }
  }
  *parseQuotedScalar() {
    const quote = this.charAt(0);
    let end = this.buffer.indexOf(quote, this.pos + 1);
    if (quote === "'") {
      while (end !== -1 && this.buffer[end + 1] === "'")
        end = this.buffer.indexOf("'", end + 2);
    } else {
      while (end !== -1) {
        let n = 0;
        while (this.buffer[end - 1 - n] === "\\")
          n += 1;
        if (n % 2 === 0)
          break;
        end = this.buffer.indexOf('"', end + 1);
      }
    }
    const qb = this.buffer.substring(0, end);
    let nl = qb.indexOf("\n", this.pos);
    if (nl !== -1) {
      while (nl !== -1) {
        const cs = this.continueScalar(nl + 1);
        if (cs === -1)
          break;
        nl = qb.indexOf("\n", cs);
      }
      if (nl !== -1) {
        end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
      }
    }
    if (end === -1) {
      if (!this.atEnd)
        return this.setNext("quoted-scalar");
      end = this.buffer.length;
    }
    yield* this.pushToIndex(end + 1, false);
    return this.flowLevel ? "flow" : "doc";
  }
  *parseBlockScalarHeader() {
    this.blockScalarIndent = -1;
    this.blockScalarKeep = false;
    let i = this.pos;
    while (true) {
      const ch = this.buffer[++i];
      if (ch === "+")
        this.blockScalarKeep = true;
      else if (ch > "0" && ch <= "9")
        this.blockScalarIndent = Number(ch) - 1;
      else if (ch !== "-")
        break;
    }
    return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
  }
  *parseBlockScalar() {
    let nl = this.pos - 1;
    let indent = 0;
    let ch;
    loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
      switch (ch) {
        case " ":
          indent += 1;
          break;
        case "\n":
          nl = i2;
          indent = 0;
          break;
        case "\r": {
          const next = this.buffer[i2 + 1];
          if (!next && !this.atEnd)
            return this.setNext("block-scalar");
          if (next === "\n")
            break;
        }
        // fallthrough
        default:
          break loop;
      }
    }
    if (!ch && !this.atEnd)
      return this.setNext("block-scalar");
    if (indent >= this.indentNext) {
      if (this.blockScalarIndent === -1)
        this.indentNext = indent;
      else {
        this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
      }
      do {
        const cs = this.continueScalar(nl + 1);
        if (cs === -1)
          break;
        nl = this.buffer.indexOf("\n", cs);
      } while (nl !== -1);
      if (nl === -1) {
        if (!this.atEnd)
          return this.setNext("block-scalar");
        nl = this.buffer.length;
      }
    }
    let i = nl + 1;
    ch = this.buffer[i];
    while (ch === " ")
      ch = this.buffer[++i];
    if (ch === "	") {
      while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
        ch = this.buffer[++i];
      nl = i - 1;
    } else if (!this.blockScalarKeep) {
      do {
        let i2 = nl - 1;
        let ch2 = this.buffer[i2];
        if (ch2 === "\r")
          ch2 = this.buffer[--i2];
        const lastChar = i2;
        while (ch2 === " ")
          ch2 = this.buffer[--i2];
        if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
          nl = i2;
        else
          break;
      } while (true);
    }
    yield SCALAR2;
    yield* this.pushToIndex(nl + 1, true);
    return yield* this.parseLineStart();
  }
  *parsePlainScalar() {
    const inFlow = this.flowLevel > 0;
    let end = this.pos - 1;
    let i = this.pos - 1;
    let ch;
    while (ch = this.buffer[++i]) {
      if (ch === ":") {
        const next = this.buffer[i + 1];
        if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
          break;
        end = i;
      } else if (isEmpty(ch)) {
        let next = this.buffer[i + 1];
        if (ch === "\r") {
          if (next === "\n") {
            i += 1;
            ch = "\n";
            next = this.buffer[i + 1];
          } else
            end = i;
        }
        if (next === "#" || inFlow && flowIndicatorChars.has(next))
          break;
        if (ch === "\n") {
          const cs = this.continueScalar(i + 1);
          if (cs === -1)
            break;
          i = Math.max(i, cs - 2);
        }
      } else {
        if (inFlow && flowIndicatorChars.has(ch))
          break;
        end = i;
      }
    }
    if (!ch && !this.atEnd)
      return this.setNext("plain-scalar");
    yield SCALAR2;
    yield* this.pushToIndex(end + 1, true);
    return inFlow ? "flow" : "doc";
  }
  *pushCount(n) {
    if (n > 0) {
      yield this.buffer.substr(this.pos, n);
      this.pos += n;
      return n;
    }
    return 0;
  }
  *pushToIndex(i, allowEmpty) {
    const s = this.buffer.slice(this.pos, i);
    if (s) {
      yield s;
      this.pos += s.length;
      return s.length;
    } else if (allowEmpty)
      yield "";
    return 0;
  }
  *pushIndicators() {
    let n = 0;
    loop: while (true) {
      switch (this.charAt(0)) {
        case "!":
          n += yield* this.pushTag();
          n += yield* this.pushSpaces(true);
          continue loop;
        case "&":
          n += yield* this.pushUntil(isNotAnchorChar);
          n += yield* this.pushSpaces(true);
          continue loop;
        case "-":
        // this is an error
        case "?":
        // this is an error outside flow collections
        case ":": {
          const inFlow = this.flowLevel > 0;
          const ch1 = this.charAt(1);
          if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
            if (!inFlow)
              this.indentNext = this.indentValue + 1;
            else if (this.flowKey)
              this.flowKey = false;
            n += yield* this.pushCount(1);
            n += yield* this.pushSpaces(true);
            continue loop;
          }
        }
      }
      break loop;
    }
    return n;
  }
  *pushTag() {
    if (this.charAt(1) === "<") {
      let i = this.pos + 2;
      let ch = this.buffer[i];
      while (!isEmpty(ch) && ch !== ">")
        ch = this.buffer[++i];
      return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
    } else {
      let i = this.pos + 1;
      let ch = this.buffer[i];
      while (ch) {
        if (tagChars.has(ch))
          ch = this.buffer[++i];
        else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
          ch = this.buffer[i += 3];
        } else
          break;
      }
      return yield* this.pushToIndex(i, false);
    }
  }
  *pushNewline() {
    const ch = this.buffer[this.pos];
    if (ch === "\n")
      return yield* this.pushCount(1);
    else if (ch === "\r" && this.charAt(1) === "\n")
      return yield* this.pushCount(2);
    else
      return 0;
  }
  *pushSpaces(allowTabs) {
    let i = this.pos - 1;
    let ch;
    do {
      ch = this.buffer[++i];
    } while (ch === " " || allowTabs && ch === "	");
    const n = i - this.pos;
    if (n > 0) {
      yield this.buffer.substr(this.pos, n);
      this.pos = i;
    }
    return n;
  }
  *pushUntil(test) {
    let i = this.pos;
    let ch = this.buffer[i];
    while (!test(ch))
      ch = this.buffer[++i];
    return yield* this.pushToIndex(i, false);
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/line-counter.js
var LineCounter = class {
  constructor() {
    this.lineStarts = [];
    this.addNewLine = (offset) => this.lineStarts.push(offset);
    this.linePos = (offset) => {
      let low = 0;
      let high = this.lineStarts.length;
      while (low < high) {
        const mid = low + high >> 1;
        if (this.lineStarts[mid] < offset)
          low = mid + 1;
        else
          high = mid;
      }
      if (this.lineStarts[low] === offset)
        return { line: low + 1, col: 1 };
      if (low === 0)
        return { line: 0, col: offset };
      const start = this.lineStarts[low - 1];
      return { line: low, col: offset - start + 1 };
    };
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/parse/parser.js
function includesToken(list, type) {
  for (let i = 0; i < list.length; ++i)
    if (list[i].type === type)
      return true;
  return false;
}
function findNonEmptyIndex(list) {
  for (let i = 0; i < list.length; ++i) {
    switch (list[i].type) {
      case "space":
      case "comment":
      case "newline":
        break;
      default:
        return i;
    }
  }
  return -1;
}
function isFlowToken(token) {
  switch (token?.type) {
    case "alias":
    case "scalar":
    case "single-quoted-scalar":
    case "double-quoted-scalar":
    case "flow-collection":
      return true;
    default:
      return false;
  }
}
function getPrevProps(parent) {
  switch (parent.type) {
    case "document":
      return parent.start;
    case "block-map": {
      const it = parent.items[parent.items.length - 1];
      return it.sep ?? it.start;
    }
    case "block-seq":
      return parent.items[parent.items.length - 1].start;
    /* istanbul ignore next should not happen */
    default:
      return [];
  }
}
function getFirstKeyStartProps(prev) {
  if (prev.length === 0)
    return [];
  let i = prev.length;
  loop: while (--i >= 0) {
    switch (prev[i].type) {
      case "doc-start":
      case "explicit-key-ind":
      case "map-value-ind":
      case "seq-item-ind":
      case "newline":
        break loop;
    }
  }
  while (prev[++i]?.type === "space") {
  }
  return prev.splice(i, prev.length);
}
function arrayPushArray(target, source) {
  if (source.length < 1e5)
    Array.prototype.push.apply(target, source);
  else
    for (let i = 0; i < source.length; ++i)
      target.push(source[i]);
}
function fixFlowSeqItems(fc) {
  if (fc.start.type === "flow-seq-start") {
    for (const it of fc.items) {
      if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
        if (it.key)
          it.value = it.key;
        delete it.key;
        if (isFlowToken(it.value)) {
          if (it.value.end)
            arrayPushArray(it.value.end, it.sep);
          else
            it.value.end = it.sep;
        } else
          arrayPushArray(it.start, it.sep);
        delete it.sep;
      }
    }
  }
}
var Parser = class {
  /**
   * @param onNewLine - If defined, called separately with the start position of
   *   each new line (in `parse()`, including the start of input).
   */
  constructor(onNewLine) {
    this.atNewLine = true;
    this.atScalar = false;
    this.indent = 0;
    this.offset = 0;
    this.onKeyLine = false;
    this.stack = [];
    this.source = "";
    this.type = "";
    this.lexer = new Lexer();
    this.onNewLine = onNewLine;
  }
  /**
   * Parse `source` as a YAML stream.
   * If `incomplete`, a part of the last line may be left as a buffer for the next call.
   *
   * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
   *
   * @returns A generator of tokens representing each directive, document, and other structure.
   */
  *parse(source, incomplete = false) {
    if (this.onNewLine && this.offset === 0)
      this.onNewLine(0);
    for (const lexeme of this.lexer.lex(source, incomplete))
      yield* this.next(lexeme);
    if (!incomplete)
      yield* this.end();
  }
  /**
   * Advance the parser by the `source` of one lexical token.
   */
  *next(source) {
    this.source = source;
    if (this.atScalar) {
      this.atScalar = false;
      yield* this.step();
      this.offset += source.length;
      return;
    }
    const type = tokenType(source);
    if (!type) {
      const message = `Not a YAML token: ${source}`;
      yield* this.pop({ type: "error", offset: this.offset, message, source });
      this.offset += source.length;
    } else if (type === "scalar") {
      this.atNewLine = false;
      this.atScalar = true;
      this.type = "scalar";
    } else {
      this.type = type;
      yield* this.step();
      switch (type) {
        case "newline":
          this.atNewLine = true;
          this.indent = 0;
          if (this.onNewLine)
            this.onNewLine(this.offset + source.length);
          break;
        case "space":
          if (this.atNewLine && source[0] === " ")
            this.indent += source.length;
          break;
        case "explicit-key-ind":
        case "map-value-ind":
        case "seq-item-ind":
          if (this.atNewLine)
            this.indent += source.length;
          break;
        case "doc-mode":
        case "flow-error-end":
          return;
        default:
          this.atNewLine = false;
      }
      this.offset += source.length;
    }
  }
  /** Call at end of input to push out any remaining constructions */
  *end() {
    while (this.stack.length > 0)
      yield* this.pop();
  }
  get sourceToken() {
    const st = {
      type: this.type,
      offset: this.offset,
      indent: this.indent,
      source: this.source
    };
    return st;
  }
  *step() {
    const top = this.peek(1);
    if (this.type === "doc-end" && top?.type !== "doc-end") {
      while (this.stack.length > 0)
        yield* this.pop();
      this.stack.push({
        type: "doc-end",
        offset: this.offset,
        source: this.source
      });
      return;
    }
    if (!top)
      return yield* this.stream();
    switch (top.type) {
      case "document":
        return yield* this.document(top);
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
        return yield* this.scalar(top);
      case "block-scalar":
        return yield* this.blockScalar(top);
      case "block-map":
        return yield* this.blockMap(top);
      case "block-seq":
        return yield* this.blockSequence(top);
      case "flow-collection":
        return yield* this.flowCollection(top);
      case "doc-end":
        return yield* this.documentEnd(top);
    }
    yield* this.pop();
  }
  peek(n) {
    return this.stack[this.stack.length - n];
  }
  *pop(error) {
    const token = error ?? this.stack.pop();
    if (!token) {
      const message = "Tried to pop an empty stack";
      yield { type: "error", offset: this.offset, source: "", message };
    } else if (this.stack.length === 0) {
      yield token;
    } else {
      const top = this.peek(1);
      if (token.type === "block-scalar") {
        token.indent = "indent" in top ? top.indent : 0;
      } else if (token.type === "flow-collection" && top.type === "document") {
        token.indent = 0;
      }
      if (token.type === "flow-collection")
        fixFlowSeqItems(token);
      switch (top.type) {
        case "document":
          top.value = token;
          break;
        case "block-scalar":
          top.props.push(token);
          break;
        case "block-map": {
          const it = top.items[top.items.length - 1];
          if (it.value) {
            top.items.push({ start: [], key: token, sep: [] });
            this.onKeyLine = true;
            return;
          } else if (it.sep) {
            it.value = token;
          } else {
            Object.assign(it, { key: token, sep: [] });
            this.onKeyLine = !it.explicitKey;
            return;
          }
          break;
        }
        case "block-seq": {
          const it = top.items[top.items.length - 1];
          if (it.value)
            top.items.push({ start: [], value: token });
          else
            it.value = token;
          break;
        }
        case "flow-collection": {
          const it = top.items[top.items.length - 1];
          if (!it || it.value)
            top.items.push({ start: [], key: token, sep: [] });
          else if (it.sep)
            it.value = token;
          else
            Object.assign(it, { key: token, sep: [] });
          return;
        }
        /* istanbul ignore next should not happen */
        default:
          yield* this.pop();
          yield* this.pop(token);
      }
      if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
        const last = token.items[token.items.length - 1];
        if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
          if (top.type === "document")
            top.end = last.start;
          else
            top.items.push({ start: last.start });
          token.items.splice(-1, 1);
        }
      }
    }
  }
  *stream() {
    switch (this.type) {
      case "directive-line":
        yield { type: "directive", offset: this.offset, source: this.source };
        return;
      case "byte-order-mark":
      case "space":
      case "comment":
      case "newline":
        yield this.sourceToken;
        return;
      case "doc-mode":
      case "doc-start": {
        const doc = {
          type: "document",
          offset: this.offset,
          start: []
        };
        if (this.type === "doc-start")
          doc.start.push(this.sourceToken);
        this.stack.push(doc);
        return;
      }
    }
    yield {
      type: "error",
      offset: this.offset,
      message: `Unexpected ${this.type} token in YAML stream`,
      source: this.source
    };
  }
  *document(doc) {
    if (doc.value)
      return yield* this.lineEnd(doc);
    switch (this.type) {
      case "doc-start": {
        if (findNonEmptyIndex(doc.start) !== -1) {
          yield* this.pop();
          yield* this.step();
        } else
          doc.start.push(this.sourceToken);
        return;
      }
      case "anchor":
      case "tag":
      case "space":
      case "comment":
      case "newline":
        doc.start.push(this.sourceToken);
        return;
    }
    const bv = this.startBlockValue(doc);
    if (bv)
      this.stack.push(bv);
    else {
      yield {
        type: "error",
        offset: this.offset,
        message: `Unexpected ${this.type} token in YAML document`,
        source: this.source
      };
    }
  }
  *scalar(scalar) {
    if (this.type === "map-value-ind") {
      const prev = getPrevProps(this.peek(2));
      const start = getFirstKeyStartProps(prev);
      let sep;
      if (scalar.end) {
        sep = scalar.end;
        sep.push(this.sourceToken);
        delete scalar.end;
      } else
        sep = [this.sourceToken];
      const map2 = {
        type: "block-map",
        offset: scalar.offset,
        indent: scalar.indent,
        items: [{ start, key: scalar, sep }]
      };
      this.onKeyLine = true;
      this.stack[this.stack.length - 1] = map2;
    } else
      yield* this.lineEnd(scalar);
  }
  *blockScalar(scalar) {
    switch (this.type) {
      case "space":
      case "comment":
      case "newline":
        scalar.props.push(this.sourceToken);
        return;
      case "scalar":
        scalar.source = this.source;
        this.atNewLine = true;
        this.indent = 0;
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        yield* this.pop();
        break;
      /* istanbul ignore next should not happen */
      default:
        yield* this.pop();
        yield* this.step();
    }
  }
  *blockMap(map2) {
    const it = map2.items[map2.items.length - 1];
    switch (this.type) {
      case "newline":
        this.onKeyLine = false;
        if (it.value) {
          const end = "end" in it.value ? it.value.end : void 0;
          const last = Array.isArray(end) ? end[end.length - 1] : void 0;
          if (last?.type === "comment")
            end?.push(this.sourceToken);
          else
            map2.items.push({ start: [this.sourceToken] });
        } else if (it.sep) {
          it.sep.push(this.sourceToken);
        } else {
          it.start.push(this.sourceToken);
        }
        return;
      case "space":
      case "comment":
        if (it.value) {
          map2.items.push({ start: [this.sourceToken] });
        } else if (it.sep) {
          it.sep.push(this.sourceToken);
        } else {
          if (this.atIndentedComment(it.start, map2.indent)) {
            const prev = map2.items[map2.items.length - 2];
            const end = prev?.value?.end;
            if (Array.isArray(end)) {
              arrayPushArray(end, it.start);
              end.push(this.sourceToken);
              map2.items.pop();
              return;
            }
          }
          it.start.push(this.sourceToken);
        }
        return;
    }
    if (this.indent >= map2.indent) {
      const atMapIndent = !this.onKeyLine && this.indent === map2.indent;
      const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
      let start = [];
      if (atNextItem && it.sep && !it.value) {
        const nl = [];
        for (let i = 0; i < it.sep.length; ++i) {
          const st = it.sep[i];
          switch (st.type) {
            case "newline":
              nl.push(i);
              break;
            case "space":
              break;
            case "comment":
              if (st.indent > map2.indent)
                nl.length = 0;
              break;
            default:
              nl.length = 0;
          }
        }
        if (nl.length >= 2)
          start = it.sep.splice(nl[1]);
      }
      switch (this.type) {
        case "anchor":
        case "tag":
          if (atNextItem || it.value) {
            start.push(this.sourceToken);
            map2.items.push({ start });
            this.onKeyLine = true;
          } else if (it.sep) {
            it.sep.push(this.sourceToken);
          } else {
            it.start.push(this.sourceToken);
          }
          return;
        case "explicit-key-ind":
          if (!it.sep && !it.explicitKey) {
            it.start.push(this.sourceToken);
            it.explicitKey = true;
          } else if (atNextItem || it.value) {
            start.push(this.sourceToken);
            map2.items.push({ start, explicitKey: true });
          } else {
            this.stack.push({
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken], explicitKey: true }]
            });
          }
          this.onKeyLine = true;
          return;
        case "map-value-ind":
          if (it.explicitKey) {
            if (!it.sep) {
              if (includesToken(it.start, "newline")) {
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              } else {
                const start2 = getFirstKeyStartProps(it.start);
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                });
              }
            } else if (it.value) {
              map2.items.push({ start: [], key: null, sep: [this.sourceToken] });
            } else if (includesToken(it.sep, "map-value-ind")) {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start, key: null, sep: [this.sourceToken] }]
              });
            } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
              const start2 = getFirstKeyStartProps(it.start);
              const key = it.key;
              const sep = it.sep;
              sep.push(this.sourceToken);
              delete it.key;
              delete it.sep;
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: start2, key, sep }]
              });
            } else if (start.length > 0) {
              it.sep = it.sep.concat(start, this.sourceToken);
            } else {
              it.sep.push(this.sourceToken);
            }
          } else {
            if (!it.sep) {
              Object.assign(it, { key: null, sep: [this.sourceToken] });
            } else if (it.value || atNextItem) {
              map2.items.push({ start, key: null, sep: [this.sourceToken] });
            } else if (includesToken(it.sep, "map-value-ind")) {
              this.stack.push({
                type: "block-map",
                offset: this.offset,
                indent: this.indent,
                items: [{ start: [], key: null, sep: [this.sourceToken] }]
              });
            } else {
              it.sep.push(this.sourceToken);
            }
          }
          this.onKeyLine = true;
          return;
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar": {
          const fs = this.flowScalar(this.type);
          if (atNextItem || it.value) {
            map2.items.push({ start, key: fs, sep: [] });
            this.onKeyLine = true;
          } else if (it.sep) {
            this.stack.push(fs);
          } else {
            Object.assign(it, { key: fs, sep: [] });
            this.onKeyLine = true;
          }
          return;
        }
        default: {
          const bv = this.startBlockValue(map2);
          if (bv) {
            if (bv.type === "block-seq") {
              if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                yield* this.pop({
                  type: "error",
                  offset: this.offset,
                  message: "Unexpected block-seq-ind on same line with key",
                  source: this.source
                });
                return;
              }
            } else if (atMapIndent) {
              map2.items.push({ start });
            }
            this.stack.push(bv);
            return;
          }
        }
      }
    }
    yield* this.pop();
    yield* this.step();
  }
  *blockSequence(seq2) {
    const it = seq2.items[seq2.items.length - 1];
    switch (this.type) {
      case "newline":
        if (it.value) {
          const end = "end" in it.value ? it.value.end : void 0;
          const last = Array.isArray(end) ? end[end.length - 1] : void 0;
          if (last?.type === "comment")
            end?.push(this.sourceToken);
          else
            seq2.items.push({ start: [this.sourceToken] });
        } else
          it.start.push(this.sourceToken);
        return;
      case "space":
      case "comment":
        if (it.value)
          seq2.items.push({ start: [this.sourceToken] });
        else {
          if (this.atIndentedComment(it.start, seq2.indent)) {
            const prev = seq2.items[seq2.items.length - 2];
            const end = prev?.value?.end;
            if (Array.isArray(end)) {
              arrayPushArray(end, it.start);
              end.push(this.sourceToken);
              seq2.items.pop();
              return;
            }
          }
          it.start.push(this.sourceToken);
        }
        return;
      case "anchor":
      case "tag":
        if (it.value || this.indent <= seq2.indent)
          break;
        it.start.push(this.sourceToken);
        return;
      case "seq-item-ind":
        if (this.indent !== seq2.indent)
          break;
        if (it.value || includesToken(it.start, "seq-item-ind"))
          seq2.items.push({ start: [this.sourceToken] });
        else
          it.start.push(this.sourceToken);
        return;
    }
    if (this.indent > seq2.indent) {
      const bv = this.startBlockValue(seq2);
      if (bv) {
        this.stack.push(bv);
        return;
      }
    }
    yield* this.pop();
    yield* this.step();
  }
  *flowCollection(fc) {
    const it = fc.items[fc.items.length - 1];
    if (this.type === "flow-error-end") {
      let top;
      do {
        yield* this.pop();
        top = this.peek(1);
      } while (top?.type === "flow-collection");
    } else if (fc.end.length === 0) {
      switch (this.type) {
        case "comma":
        case "explicit-key-ind":
          if (!it || it.sep)
            fc.items.push({ start: [this.sourceToken] });
          else
            it.start.push(this.sourceToken);
          return;
        case "map-value-ind":
          if (!it || it.value)
            fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
          else if (it.sep)
            it.sep.push(this.sourceToken);
          else
            Object.assign(it, { key: null, sep: [this.sourceToken] });
          return;
        case "space":
        case "comment":
        case "newline":
        case "anchor":
        case "tag":
          if (!it || it.value)
            fc.items.push({ start: [this.sourceToken] });
          else if (it.sep)
            it.sep.push(this.sourceToken);
          else
            it.start.push(this.sourceToken);
          return;
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar": {
          const fs = this.flowScalar(this.type);
          if (!it || it.value)
            fc.items.push({ start: [], key: fs, sep: [] });
          else if (it.sep)
            this.stack.push(fs);
          else
            Object.assign(it, { key: fs, sep: [] });
          return;
        }
        case "flow-map-end":
        case "flow-seq-end":
          fc.end.push(this.sourceToken);
          return;
      }
      const bv = this.startBlockValue(fc);
      if (bv)
        this.stack.push(bv);
      else {
        yield* this.pop();
        yield* this.step();
      }
    } else {
      const parent = this.peek(2);
      if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
        yield* this.pop();
        yield* this.step();
      } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        fixFlowSeqItems(fc);
        const sep = fc.end.splice(1, fc.end.length);
        sep.push(this.sourceToken);
        const map2 = {
          type: "block-map",
          offset: fc.offset,
          indent: fc.indent,
          items: [{ start, key: fc, sep }]
        };
        this.onKeyLine = true;
        this.stack[this.stack.length - 1] = map2;
      } else {
        yield* this.lineEnd(fc);
      }
    }
  }
  flowScalar(type) {
    if (this.onNewLine) {
      let nl = this.source.indexOf("\n") + 1;
      while (nl !== 0) {
        this.onNewLine(this.offset + nl);
        nl = this.source.indexOf("\n", nl) + 1;
      }
    }
    return {
      type,
      offset: this.offset,
      indent: this.indent,
      source: this.source
    };
  }
  startBlockValue(parent) {
    switch (this.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
        return this.flowScalar(this.type);
      case "block-scalar-header":
        return {
          type: "block-scalar",
          offset: this.offset,
          indent: this.indent,
          props: [this.sourceToken],
          source: ""
        };
      case "flow-map-start":
      case "flow-seq-start":
        return {
          type: "flow-collection",
          offset: this.offset,
          indent: this.indent,
          start: this.sourceToken,
          items: [],
          end: []
        };
      case "seq-item-ind":
        return {
          type: "block-seq",
          offset: this.offset,
          indent: this.indent,
          items: [{ start: [this.sourceToken] }]
        };
      case "explicit-key-ind": {
        this.onKeyLine = true;
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        start.push(this.sourceToken);
        return {
          type: "block-map",
          offset: this.offset,
          indent: this.indent,
          items: [{ start, explicitKey: true }]
        };
      }
      case "map-value-ind": {
        this.onKeyLine = true;
        const prev = getPrevProps(parent);
        const start = getFirstKeyStartProps(prev);
        return {
          type: "block-map",
          offset: this.offset,
          indent: this.indent,
          items: [{ start, key: null, sep: [this.sourceToken] }]
        };
      }
    }
    return null;
  }
  atIndentedComment(start, indent) {
    if (this.type !== "comment")
      return false;
    if (this.indent <= indent)
      return false;
    return start.every((st) => st.type === "newline" || st.type === "space");
  }
  *documentEnd(docEnd) {
    if (this.type !== "doc-mode") {
      if (docEnd.end)
        docEnd.end.push(this.sourceToken);
      else
        docEnd.end = [this.sourceToken];
      if (this.type === "newline")
        yield* this.pop();
    }
  }
  *lineEnd(token) {
    switch (this.type) {
      case "comma":
      case "doc-start":
      case "doc-end":
      case "flow-seq-end":
      case "flow-map-end":
      case "map-value-ind":
        yield* this.pop();
        yield* this.step();
        break;
      case "newline":
        this.onKeyLine = false;
      // fallthrough
      case "space":
      case "comment":
      default:
        if (token.end)
          token.end.push(this.sourceToken);
        else
          token.end = [this.sourceToken];
        if (this.type === "newline")
          yield* this.pop();
    }
  }
};

// cli/node_modules/.pnpm/yaml@2.9.1/node_modules/yaml/browser/dist/public-api.js
function parseOptions(options) {
  const prettyErrors = options.prettyErrors !== false;
  const lineCounter = options.lineCounter || prettyErrors && new LineCounter() || null;
  return { lineCounter, prettyErrors };
}
function parseDocument(source, options = {}) {
  const { lineCounter, prettyErrors } = parseOptions(options);
  const parser = new Parser(lineCounter?.addNewLine);
  const composer = new Composer(options);
  let doc = null;
  for (const _doc of composer.compose(parser.parse(source), true, source.length)) {
    if (!doc)
      doc = _doc;
    else if (doc.options.logLevel !== "silent") {
      doc.errors.push(new YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
      break;
    }
  }
  if (prettyErrors && lineCounter) {
    doc.errors.forEach(prettifyError(source, lineCounter));
    doc.warnings.forEach(prettifyError(source, lineCounter));
  }
  return doc;
}
function parse(src, reviver, options) {
  let _reviver = void 0;
  if (typeof reviver === "function") {
    _reviver = reviver;
  } else if (options === void 0 && reviver && typeof reviver === "object") {
    options = reviver;
  }
  const doc = parseDocument(src, options);
  if (!doc)
    return null;
  doc.warnings.forEach((warning) => warn(doc.options.logLevel, warning));
  if (doc.errors.length > 0) {
    if (doc.options.logLevel !== "silent")
      throw doc.errors[0];
    else
      doc.errors = [];
  }
  return doc.toJS(Object.assign({ reviver: _reviver }, options));
}
function stringify3(value, replacer, options) {
  let _replacer = null;
  if (typeof replacer === "function" || Array.isArray(replacer)) {
    _replacer = replacer;
  } else if (options === void 0 && replacer) {
    options = replacer;
  }
  if (typeof options === "string")
    options = options.length;
  if (typeof options === "number") {
    const indent = Math.round(options);
    options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
  }
  if (value === void 0) {
    const { keepUndefined } = options ?? replacer ?? {};
    if (!keepUndefined)
      return void 0;
  }
  if (isDocument(value) && !_replacer)
    return value.toString(options);
  return new Document(value, _replacer, options).toString(options);
}

// backend/lib/shared/is-record.ts
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

// cli/src/read-if-present.ts
var isMissing = (error) => error instanceof Error && "code" in error && error.code === "ENOENT";
async function readIfPresent(io, path) {
  try {
    return new TextDecoder().decode(await io.readFile(path));
  } catch (error) {
    if (isMissing(error)) return null;
    throw new CliError("usage", `Cannot read ${path}`, { exit: EXIT.usage });
  }
}

// cli/src/config/config-path.ts
var CONFIG_FILE = "config.yaml";
function configPath(io) {
  return `${io.configDir}/${CONFIG_FILE}`;
}

// cli/src/config/is-config.ts
function isOptionalText(value) {
  return value === void 0 || typeof value === "string" && value !== "";
}
function isAgentEntry(value) {
  if (!isRecord(value)) return false;
  return typeof value.api_key === "string" && value.api_key !== "" && isOptionalText(value.name);
}
function isWorkspace(value) {
  if (!isRecord(value)) return false;
  const agents = value.agents ?? {};
  return [value.api_url, value.main_key, value.default_agent].every((text2) => isOptionalText(text2)) && isRecord(agents) && Object.values(agents).every((entry) => isAgentEntry(entry));
}
function isConfig(value) {
  if (!isRecord(value) || !isOptionalText(value.default_workspace)) return false;
  return isRecord(value.workspaces) && Object.values(value.workspaces).every((workspace) => isWorkspace(workspace));
}

// cli/src/config/read-config.ts
function brokenConfig(io) {
  return new CliError(
    "invalid_config",
    `${configPath(io)} is not a valid AgenticID config. Fix or remove it, then run agenticid login`,
    { exit: EXIT.usage }
  );
}
function parseFile(io, text2) {
  try {
    return parse(text2) ?? {};
  } catch {
    throw brokenConfig(io);
  }
}
async function readConfig(io) {
  const saved = parseFile(io, await readIfPresent(io, configPath(io)) ?? "");
  const config = isRecord(saved) ? { ...saved, workspaces: saved.workspaces ?? {} } : saved;
  if (isConfig(config)) return config;
  throw brokenConfig(io);
}

// cli/src/config/write-config.ts
var HEADER = "# AgenticID CLI sign-ins. Keep this file private: it holds keys.\n# Docs: https://agenticid.cloud/docs/setup/authentication\n";
function skipEmptyParts({ agents, ...others }) {
  const hasAgents = Object.keys(agents ?? {}).length > 0;
  return {
    api_url: others.api_url,
    main_key: others.main_key,
    default_agent: others.default_agent,
    agents: hasAgents ? agents : void 0
  };
}
async function writeConfig(io, config) {
  const workspaces = {};
  for (const [name, workspace] of Object.entries(config.workspaces)) {
    workspaces[name] = skipEmptyParts(workspace);
  }
  const text2 = stringify3({ default_workspace: config.default_workspace, workspaces });
  await io.writeFile(configPath(io), new TextEncoder().encode(`${HEADER}${text2}`));
}

// cli/src/commands/login.ts
var NOTE = "Note: this key's agent is not an Admin, so admin commands will be refused\n";
async function readKey(context) {
  const { env, secret, stdin } = context.io;
  const given = readText(context, "key") ?? env.AGENTICID_API_KEY ?? "";
  const typed = given === "" ? await secret("AgenticID key: ") ?? await stdin() : given;
  const key = typed.trim();
  if (key === "") throw usageError("No key given. Create one on the agent's page in the console");
  return key;
}
function checkFlags(context) {
  if (!isOn(context, "main") || context.chosenAgent === null) return;
  throw usageError("Use --main or --agent, not both");
}
function checkOwner({ chosenAgent }, id) {
  if (chosenAgent === null || chosenAgent === id) return;
  const message = `This key belongs to agent ${id}, not ${chosenAgent}`;
  throw new CliError("wrong_agent", message, { exit: EXIT.usage });
}
function saveAgentKey(workspace, key, { id, displayName }) {
  workspace.agents = { ...workspace.agents, [id]: agentEntry(key, displayName) };
  const hasChoice = workspace.default_agent !== void 0 || workspace.main_key !== void 0;
  if (!hasChoice) workspace.default_agent = id;
}
async function saveKey(context, key, agent) {
  const config = await readConfig(context.io);
  const workspace = openWorkspace(config, context.workspace);
  delete workspace.api_url;
  if (context.apiUrl !== DEFAULT_API_URL) workspace.api_url = context.apiUrl;
  if (isOn(context, "main")) workspace.main_key = key;
  else saveAgentKey(workspace, key, agent);
  config.default_workspace ??= context.workspace;
  await writeConfig(context.io, config);
}
function showSignIn(context, { agent, scopes }) {
  const { workspace } = context;
  const isMain = isOn(context, "main");
  const isLimited = isMain && agent.role !== "admin";
  const warning = isLimited ? "This key's agent is not an Admin" : void 0;
  const answer = { workspace, saved: isMain ? "main" : "agent", agent, scopes, warning };
  showAnswer(context, answer, () => {
    const kind = isMain ? "main key" : `agent ${agent.id}`;
    const who = `${agent.displayName} <${agent.address ?? ""}>`;
    return `Signed in as ${who} (workspace ${workspace}, ${kind})
${isLimited ? NOTE : ""}`;
  });
}
var loginCommand = {
  path: ["login"],
  summary: "Save an agent's key, or the workspace's main key, in ~/.agenticid/config.yaml",
  example: "agenticid login --workspace acme --agent ag_0123456789abcdef   (or: agenticid login --workspace acme --main)",
  positionals: [],
  flags: [
    {
      name: "key",
      type: "string",
      description: "The key (otherwise AGENTICID_API_KEY or a hidden prompt)"
    },
    MAIN_FLAG
  ],
  run: async (context) => {
    const key = await readKey(context);
    checkFlags(context);
    const me = await request(context, "GET /v1/me", { key });
    if (!isOn(context, "main")) checkOwner(context, me.agent.id);
    await saveKey(context, key, me.agent);
    showSignIn(context, me);
  }
};

// cli/src/config/drop-entry.ts
function dropEntry(entries, name) {
  return Object.fromEntries(Object.entries(entries ?? {}).filter(([key]) => key !== name));
}

// cli/src/commands/logout.ts
function forgetAll(config) {
  const names = Object.keys(config.workspaces);
  config.workspaces = {};
  delete config.default_workspace;
  return names;
}
function forgetMainKey(config, name) {
  const workspace = config.workspaces[name];
  if (workspace?.main_key === void 0) return [];
  delete workspace.main_key;
  return [`${name} main key`];
}
function forgetAgent(config, name, agent) {
  const workspace = config.workspaces[name];
  if (!workspace) return [];
  const isSaved = workspace.agents?.[agent] !== void 0;
  workspace.agents = dropEntry(workspace.agents, agent);
  if (workspace.default_agent === agent) delete workspace.default_agent;
  return isSaved ? [`${name} agent ${agent}`] : [];
}
function forgetWorkspace(config, name) {
  const isSaved = config.workspaces[name] !== void 0;
  config.workspaces = dropEntry(config.workspaces, name);
  if (config.default_workspace === name) delete config.default_workspace;
  return isSaved ? [name] : [];
}
function forgetKeys(context, config) {
  const { workspace, chosenAgent } = context;
  if (isOn(context, "all")) return forgetAll(config);
  if (isOn(context, "main")) return forgetMainKey(config, workspace);
  if (chosenAgent !== null) return forgetAgent(config, workspace, chosenAgent);
  return forgetWorkspace(config, workspace);
}
var logoutCommand = {
  path: ["logout"],
  summary: "Forget saved keys: one agent's, the main key, a whole workspace or everything",
  example: "agenticid logout --workspace acme --agent ag_0123456789abcdef   (or: --main, or no flag for the whole workspace, or --all)",
  positionals: [],
  flags: [{ name: "all", type: "boolean", description: "Forget every workspace" }, MAIN_FLAG],
  run: async (context) => {
    const config = await readConfig(context.io);
    const loggedOut = forgetKeys(context, config);
    await writeConfig(context.io, config);
    showAnswer(
      context,
      { loggedOut },
      () => loggedOut.length > 0 ? `Signed out of ${loggedOut.join(", ")}
` : "Nothing was saved\n"
    );
  }
};

// backend/lib/shared/parse-json.ts
function parseJson(text2) {
  try {
    return JSON.parse(text2);
  } catch (error) {
    if (error instanceof SyntaxError) return void 0;
    throw error;
  }
}

// backend/lib/shared/json-object.ts
function jsonObject(text2) {
  const value = parseJson(text2);
  return isRecord(value) ? value : {};
}

// cli/src/is-timeout.ts
var isTimeout = (error) => error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");

// cli/src/config/read-key-owner.ts
var TIMEOUT_MS = 3e4;
var UNAUTHORIZED = 401;
async function askServer(io, { key, apiUrl }) {
  const response = await io.fetch(`${apiUrl}/v1/me`, {
    headers: { authorization: `Bearer ${key}`, accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (response.status === UNAUTHORIZED) return { reason: "the key no longer works" };
  if (!response.ok) return { reason: `the API answered ${response.status}` };
  const { agent } = jsonObject(await response.text());
  if (!isRecord(agent) || typeof agent.id !== "string") throw new Error("No agent in the answer");
  return { id: agent.id, name: typeof agent.displayName === "string" ? agent.displayName : "" };
}
async function readKeyOwner(io, saved) {
  return askServer(io, saved).catch((error) => {
    const reason = isTimeout(error) ? "no answer within 30 seconds from" : "cannot reach";
    return { reason: `${reason} ${saved.apiUrl}` };
  });
}

// cli/src/legacy-sign-ins.ts
async function legacySignIns(io) {
  const text2 = io.legacyConfigFile ? await readIfPresent(io, io.legacyConfigFile) : null;
  const { profiles } = jsonObject(text2 ?? "");
  if (!isRecord(profiles)) return [];
  return Object.entries(profiles).flatMap(([name, saved]) => {
    const key = isRecord(saved) && typeof saved.key === "string" ? saved.key.trim() : "";
    if (!isRecord(saved) || !key) return [];
    const apiUrl = typeof saved.apiUrl === "string" ? saved.apiUrl.replace(/\/+$/u, "") : DEFAULT_API_URL;
    return [{ name, key, apiUrl }];
  });
}

// cli/src/commands/config/import.ts
function chooseWorkspace(context, config, { name, apiUrl }) {
  const { workspace } = context;
  return apiUrl === (config.workspaces[workspace]?.api_url ?? context.apiUrl) ? workspace : name;
}
function saveOld(workspace, { name, key, apiUrl }, entry) {
  const [id, label] = entry;
  if (apiUrl !== DEFAULT_API_URL) workspace.api_url = apiUrl;
  const known = workspace.agents ?? {};
  workspace.agents = { ...known, [id]: known[id] ?? agentEntry(key, label) };
  const hasChoice = workspace.default_agent !== void 0 || workspace.main_key !== void 0;
  if (name === "default" && !hasChoice) workspace.default_agent = id;
}
function importOne(context, config, [saved, owner]) {
  const from = saved.name;
  if ("reason" in owner) return { from, reason: owner.reason };
  const workspace = chooseWorkspace(context, config, saved);
  saveOld(openWorkspace(config, workspace), saved, [owner.id, owner.name]);
  return { from, workspace, agent: owner.id };
}
function describeImport(file, imported, skipped) {
  const lines = [
    ...imported.map(
      ({ from, workspace, agent }) => `Imported ${from} as workspace ${workspace}, agent ${agent}`
    ),
    ...skipped.map(({ from, reason }) => `Skipped ${from}: ${reason}`)
  ];
  if (lines.length === 0) return "No older sign-ins to import\n";
  return `${lines.join("\n")}
The old file is unchanged. Saved to ${file}
`;
}
var configImport = {
  path: ["config", "import"],
  summary: "Copy sign-ins saved by older versions (~/.config/agenticid/config.json) into config.yaml, under their agent IDs",
  example: "agenticid config import --workspace acme",
  positionals: [],
  flags: [],
  run: async (context) => {
    const { io } = context;
    const config = await readConfig(io);
    const found = await legacySignIns(io);
    const owners = await Promise.all(
      found.map(async (saved) => [saved, await readKeyOwner(io, saved)])
    );
    const results = owners.map((owner) => importOne(context, config, owner));
    const imported = results.flatMap((result) => "agent" in result ? [result] : []);
    const skipped = results.flatMap((result) => "reason" in result ? [result] : []);
    if (imported.length > 0) {
      config.default_workspace ??= context.workspace;
      await writeConfig(io, config);
    }
    const file = configPath(io);
    showAnswer(context, { imported, skipped, file }, () => describeImport(file, imported, skipped));
  }
};

// cli/src/config/mask-key.ts
var SHOWN = 10;
function maskKey(key) {
  return `${key.slice(0, SHOWN)}\u2026`;
}

// cli/src/commands/config/list.ts
function listAgents({ agents }) {
  return Object.entries(agents ?? {}).map(([id, { api_key: key, name = null }]) => ({
    id,
    name,
    key: maskKey(key)
  }));
}
function listWorkspaces(config) {
  const chosen = config.default_workspace ?? DEFAULT_WORKSPACE;
  return Object.entries(config.workspaces).map(([name, workspace]) => ({
    name,
    default: name === chosen,
    apiUrl: workspace.api_url ?? DEFAULT_API_URL,
    mainKey: workspace.main_key === void 0 ? null : maskKey(workspace.main_key),
    defaultAgent: workspace.default_agent ?? null,
    agents: listAgents(workspace)
  }));
}
function drawKeys(workspace) {
  const { apiUrl, mainKey, defaultAgent, agents } = workspace;
  const name = `${workspace.name}${workspace.default ? " *" : ""}`;
  const main = mainKey === null ? [] : [[name, "main", "", mainKey, apiUrl]];
  const others = agents.map((agent) => [
    name,
    agent.id === defaultAgent ? `${agent.id} *` : agent.id,
    agent.name ?? "",
    agent.key,
    apiUrl
  ]);
  return [...main, ...others];
}
function describeKeys(workspaces) {
  const rows = workspaces.flatMap((workspace) => drawKeys(workspace));
  if (rows.length === 0) return "No saved keys. Run agenticid login\n";
  return `${drawTable(rows, ["WORKSPACE", "AGENT", "NAME", "KEY", "API"])}* default
`;
}
var configList = {
  path: ["config", "list"],
  summary: "Show saved workspaces, main keys and agent keys (keys masked)",
  example: "agenticid config list",
  positionals: [],
  flags: [],
  run: async (context) => {
    const config = await readConfig(context.io);
    const file = configPath(context.io);
    const workspaces = listWorkspaces(config);
    const defaultWorkspace = config.default_workspace ?? null;
    showAnswer(
      context,
      { file, defaultWorkspace, workspaces },
      () => `${file}
${describeKeys(workspaces)}`
    );
  }
};

// cli/src/commands/config/use.ts
function missing(code, message) {
  return new CliError(code, message, { exit: EXIT.signIn });
}
function findWorkspace(config, name) {
  const workspace = config.workspaces[name];
  if (workspace) return workspace;
  throw missing(
    "missing_workspace",
    `No saved workspace ${name}. Run agenticid login --workspace ${name}`
  );
}
function chooseAgent(workspace, agent, name) {
  if (!workspace.agents?.[agent]) {
    throw missing("missing_agent", `No saved key for agent ${agent} in workspace ${name}`);
  }
  workspace.default_agent = agent;
}
function chooseMainKey(workspace, name) {
  if (workspace.main_key === void 0) {
    throw missing(
      "missing_main",
      `No main key in workspace ${name}. Run agenticid login --workspace ${name} --main`
    );
  }
  delete workspace.default_agent;
}
function describeChoice({ default_agent: agent, main_key: key }) {
  if (agent !== void 0) return `agent ${agent}`;
  return key === void 0 ? "no key yet" : "main key";
}
var configUse = {
  path: ["config", "use"],
  summary: "Set the default workspace, and its default agent (--agent) or the main key (--main)",
  example: "agenticid config use --workspace acme --agent ag_0123456789abcdef",
  positionals: [],
  flags: [MAIN_FLAG],
  run: async (context) => {
    const name = context.workspace;
    const config = await readConfig(context.io);
    const workspace = findWorkspace(config, name);
    const agent = readText(context, "agent")?.trim() ?? "";
    const isMain = isOn(context, "main");
    if (agent !== "" && isMain) throw usageError("Use --main or --agent, not both");
    if (agent !== "") chooseAgent(workspace, agent, name);
    if (isMain) chooseMainKey(workspace, name);
    config.default_workspace = name;
    await writeConfig(context.io, config);
    const answer = { defaultWorkspace: name, defaultAgent: workspace.default_agent ?? null };
    showAnswer(context, answer, () => `Default workspace ${name} (${describeChoice(workspace)})
`);
  }
};

// cli/src/commands/config/index.ts
var CONFIG_COMMANDS = [
  loginCommand,
  logoutCommand,
  configList,
  configUse,
  configImport
];

// cli/src/sign-in/check-member-server.ts
function checkMemberServer({ apiUrl, parsed }) {
  if (apiUrl === DEFAULT_API_URL || parsed.flags["api-url"] === apiUrl) return;
  throw usageError("Specify a custom server explicitly with --api-url for a member session");
}

// cli/src/sign-in/read-session-token.ts
function readSessionToken({ io }) {
  const token = io.env.AGENTICID_SESSION_TOKEN?.trim() ?? "";
  if (token !== "") return token;
  throw new CliError(
    "not_signed_in",
    "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
    { exit: EXIT.signIn }
  );
}

// cli/src/commands/console/read.ts
var consoleRead = {
  path: ["console", "read"],
  summary: "Read one workspace section using a member session",
  example: "agenticid console read audit --offset 25",
  positionals: [
    {
      name: "part",
      required: true,
      description: "counts, days, total, storage, busiest, activity, audit, domain, directory, org, agent, reports, people, keys or message"
    }
  ],
  flags: [
    { name: "offset", type: "number", description: "Rows to skip (pages of 25)" },
    { name: "slug", type: "string", description: "Agent for agent, reports or keys" },
    { name: "message", type: "string", description: "Message ID for message" }
  ],
  run: async (context) => {
    const part = readArgument(context, 0);
    if (!/^[a-z]+$/u.test(part)) throw usageError("Invalid section name");
    const key = readSessionToken(context);
    checkMemberServer(context);
    const query = writeQuery({
      offset: readNumber(context, "offset"),
      slug: readText(context, "slug"),
      message: readText(context, "message")
    });
    const headers = { "x-console-part": part };
    const response = await context.send({
      method: "GET",
      path: `/api/console${query}`,
      key,
      headers
    });
    const answer = await response.json();
    context.io.out(writeJson(answer));
  }
};

// cli/src/databases/database-arguments.ts
var DATABASE_ARGUMENT = {
  name: "database",
  description: "Database id (dbs_\u2026, see `databases list`)",
  required: true
};
var TABLE_ARGUMENT = {
  name: "table",
  description: "Table key, like `orders`",
  required: true
};
var FIELD_ARGUMENT = {
  name: "field",
  description: "Full field key, like `contact_email__email`",
  required: true
};
var ROW_ARGUMENT = {
  name: "row",
  description: "Row id (rec_\u2026, see `databases rows list`)",
  required: true
};

// cli/src/commands/databases/archive.ts
var databasesArchive = {
  path: ["databases", "archive"],
  summary: "Archive a database (Owner): it leaves the default list and stops accepting changes",
  example: "agenticid databases archive dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/databases/{id}/archive", { path });
    const { name, id } = answer.database;
    showAnswer(context, answer, () => `Archived ${name} (${id})
`);
  }
};

// cli/src/commands/databases/candidates.ts
function drawCandidates({ agents, teams, people, workspace }) {
  return [
    ...agents.map(({ id, name, slug }) => [id, "agent", name, slug]),
    ...teams.map(({ id, name, label }) => [id, "team", name, label]),
    ...people.map(({ id, name, email }) => [id, "person", name, email]),
    [workspace.id, "workspace", workspace.name, "every agent and every member"]
  ];
}
var databasesCandidates = {
  path: ["databases", "candidates"],
  summary: "List the agents, agent teams, people and the workspace you can give a role on this database (Owner)",
  example: "agenticid databases candidates dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/candidates", { path });
    showAnswer(
      context,
      answer,
      () => drawTable(drawCandidates(answer), ["ID", "TYPE", "NAME", "DETAIL"])
    );
  }
};

// cli/src/databases/read-table-path.ts
function readTablePath(context) {
  return { id: readArgument(context, 0), table: readArgument(context, 1) };
}

// cli/src/databases/read-row-path.ts
function readRowPath(context) {
  return { ...readTablePath(context), row: readArgument(context, 2) };
}

// cli/src/commands/databases/comments/add.ts
var databasesCommentsAdd = {
  path: ["databases", "comments", "add"],
  summary: "Comment on a row (Commenter)",
  example: 'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [{ name: "body", type: "string", description: "The comment (1 to 1000 characters)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments",
      { path: readRowPath(context), body: { body: requireText(context, "body") } }
    );
    showAnswer(context, answer, () => `Commented (${answer.comment.id})
`);
  }
};

// cli/src/commands/databases/comments/edit.ts
var databasesCommentsEdit = {
  path: ["databases", "comments", "edit"],
  summary: "Change your own comment",
  example: 'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
  positionals: [
    DATABASE_ARGUMENT,
    { name: "comment", description: "Comment id (cm_\u2026)", required: true }
  ],
  flags: [{ name: "body", type: "string", description: "The new text (1 to 1000 characters)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}/comments/{commentId}", {
      path: { id: readArgument(context, 0), commentId: readArgument(context, 1) },
      body: { body: requireText(context, "body") }
    });
    showAnswer(context, answer, () => `Edited ${answer.comment.id}
`);
  }
};

// cli/src/output/write-date.ts
function writeDate(milliseconds) {
  return milliseconds === null ? "" : writeTime(new Date(milliseconds).toISOString());
}

// cli/src/commands/databases/comments/get.ts
function describeComment(comment) {
  const { id, tableKey, rowId, author, body, createdAt, editedAt } = comment;
  const edited = editedAt === null ? "" : `, edited ${writeDate(editedAt)}`;
  return drawCard({
    heading: `${id}  on ${tableKey}/${rowId}`,
    fields: [
      ["By", author],
      ["Written", `${writeDate(createdAt)}${edited}`]
    ],
    text: body
  });
}
var databasesCommentsGet = {
  path: ["databases", "comments", "get"],
  summary: "Show one comment",
  example: "agenticid databases comments get dbs_abc123 cm_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    {
      name: "comment",
      description: "Comment id (cm_\u2026, see `databases timeline`)",
      required: true
    }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), commentId: readArgument(context, 1) };
    const answer = await request(context, "GET /v1/databases/{id}/comments/{commentId}", { path });
    showAnswer(context, answer, () => describeComment(answer.comment));
  }
};

// cli/src/commands/databases/comments/remove.ts
var databasesCommentsRemove = {
  path: ["databases", "comments", "remove"],
  summary: "Remove a comment: its author, or an Owner. The text disappears; the timeline notes who removed it",
  example: "agenticid databases comments remove dbs_abc123 cm_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    { name: "comment", description: "Comment id (cm_\u2026)", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/databases/{id}/comments/{commentId}", {
      path: { id: readArgument(context, 0), commentId: readArgument(context, 1) }
    });
    showAnswer(context, answer, () => `Removed ${answer.id}
`);
  }
};

// cli/src/commands/databases/comments/index.ts
var DATABASE_COMMENTS_COMMANDS = [
  databasesCommentsAdd,
  databasesCommentsGet,
  databasesCommentsEdit,
  databasesCommentsRemove
];

// cli/src/commands/databases/create.ts
var databasesCreate = {
  path: ["databases", "create"],
  summary: "Create a database; you are its first Owner",
  example: 'agenticid databases create --name "Orders" --description "Customer orders"',
  positionals: [],
  flags: [
    { name: "name", type: "string", description: "The database's name (up to 80 characters)" },
    { name: "description", type: "string", description: "What it is for (up to 500 characters)" },
    {
      name: "team",
      type: "string",
      description: "Make it a team database: team id (tm_\u2026) or exact name. The team gets the Editor role. Default: personal, private to you"
    }
  ],
  auth: true,
  run: async (context) => {
    const team = readText(context, "team");
    const answer = await request(context, "POST /v1/databases", {
      body: {
        name: requireText(context, "name"),
        description: readText(context, "description"),
        teamId: team === void 0 ? void 0 : await findTeamId(context, team)
      }
    });
    const { name, id, storage } = answer.database;
    showAnswer(context, answer, () => `Created ${name} (${id}), storage ${storage}
`);
  }
};

// backend/lib/shared/databases/field-types.ts
var FIELD_TYPES = [
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "email",
  "phone",
  "url",
  "date",
  "timestamp",
  "checkbox",
  "single_select",
  "person",
  "relation"
];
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

// backend/lib/shared/databases/field-problem.ts
var fieldProblem = (message) => ({ ok: false, message });

// backend/lib/shared/databases/limits.ts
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

// backend/lib/shared/databases/check-bare-name.ts
var BARE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
function checkBareName(raw, what = "name") {
  if (typeof raw !== "string" || !raw) return fieldProblem(`Give the ${what}`);
  if (raw.includes("__")) {
    const column = what === "name" ? "<name>__<type>" : "that name";
    return fieldProblem(
      `The ${what} "${raw}" contains "__", which is reserved. Give the bare ${what} and the type separately; the column becomes ${column}`
    );
  }
  if (raw.length > LIMITS.nameMax) {
    return fieldProblem(`The ${what} can have up to ${LIMITS.nameMax} characters`);
  }
  if (!BARE.test(raw)) {
    return fieldProblem(
      `The ${what} "${raw}" must use lower case letters, digits and single underscores, and start with a letter`
    );
  }
  return { ok: true, name: raw };
}

// cli/src/databases/check-plain-name.ts
var CHECKS = {
  field: { label: "name", place: "name", code: "invalid_field" },
  table: { label: "table key", place: "key", code: "invalid_table" }
};
function checkPlainName(name, kind) {
  if (!name.includes("__")) return;
  const { label, place, code } = CHECKS[kind];
  const check = checkBareName(name, label);
  if (!check.ok) throw new CliError(code, `${place}: ${check.message}`, { exit: EXIT.refused });
}

// cli/src/databases/describe-field.ts
function describeField(field) {
  return drawCard({
    heading: field.key,
    fields: [
      ["Name", field.name],
      ["Type", field.type],
      ["Label", field.label],
      ["Required", field.required ? "yes" : "no"],
      ["Default", String(field.default ?? "none")],
      ["Settings", JSON.stringify(field.settings)],
      ["Updated-at", field.updatedAt],
      ["Archived", field.archived ? "yes" : void 0]
    ]
  });
}

// cli/src/flags/parse-json.ts
function parseJson2(text2) {
  try {
    return JSON.parse(text2);
  } catch (error) {
    if (error instanceof SyntaxError) return void 0;
    throw error;
  }
}

// cli/src/databases/read-json-flag.ts
function readJsonFlag(context, name, message) {
  const text2 = readText(context, name);
  if (text2 === void 0) return void 0;
  const value = parseJson2(text2);
  if (isRecord(value)) return value;
  throw usageError(message);
}

// cli/src/databases/read-settings.ts
var SETTINGS_FLAGS = [
  {
    name: "settings-json",
    type: "string",
    description: `Settings as JSON: maxLength; min, max; precision, scale; options; table. Like '{"maxLength": 100}'`
  },
  {
    name: "option",
    type: "repeat",
    description: "A choice of a single_select field, <key>:<label> (repeat the flag)"
  },
  { name: "table", type: "string", description: "For a relation field: the table it points at" }
];
function readChoice(text2) {
  const at = text2.indexOf(":");
  if (at < 1) throw usageError(`--option needs <key>:<label>, got "${text2}"`);
  return { key: text2.slice(0, at).trim(), label: text2.slice(at + 1).trim() };
}
function readSettings(context) {
  const message = `--settings-json must be a JSON object, like '{"maxLength": 100}'`;
  const given = readJsonFlag(context, "settings-json", message);
  const options = readList(context, "option").map((text2) => readChoice(text2));
  const table = readText(context, "table");
  if (given === void 0 && options.length === 0 && table === void 0) return void 0;
  return {
    ...given,
    ...options.length > 0 ? { options } : {},
    ...table === void 0 ? {} : { table }
  };
}

// cli/src/databases/read-typed-value.ts
function readTypedValue(type, text2) {
  if (text2 === "null") return null;
  if (type === "integer" && /^-?\d+$/u.test(text2.trim())) return Number(text2);
  if (type === "checkbox" && (text2 === "true" || text2 === "false")) return text2 === "true";
  return text2;
}

// cli/src/commands/databases/fields/add.ts
function readDefault(context, type) {
  const text2 = readText(context, "default");
  return text2 === void 0 ? void 0 : readTypedValue(type, text2);
}
var databasesFieldsAdd = {
  path: ["databases", "fields", "add"],
  summary: "Add a field from a bare name and a type (Owner); its full key is <name>__<type suffix>",
  example: "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    {
      name: "name",
      type: "string",
      description: "The bare name: lower case letters, digits and single underscores. Never the type suffix; `__` is refused"
    },
    { name: "type", type: "string", description: `The type: ${FIELD_TYPES.join(", ")}` },
    {
      name: "label",
      type: "string",
      description: "What the console shows (default: made from the name)"
    },
    {
      name: "required",
      type: "boolean",
      description: "Every row needs a value (existing rows need a default)"
    },
    {
      name: "default",
      type: "string",
      description: "The value new rows take when none is given"
    },
    ...SETTINGS_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const name = requireText(context, "name");
    const type = requireText(context, "type");
    checkPlainName(name, "field");
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/fields", {
      path: readTablePath(context),
      body: {
        name,
        type,
        label: readText(context, "label"),
        required: readSwitch(context, "required"),
        default: readDefault(context, type),
        settings: readSettings(context)
      }
    });
    const { field } = answer;
    showAnswer(context, answer, () => `Added ${field.key}
${describeField(field)}`);
  }
};

// cli/src/databases/read-field-path.ts
function readFieldPath(context) {
  return { ...readTablePath(context), field: readArgument(context, 2) };
}

// cli/src/commands/databases/fields/archive.ts
var databasesFieldsArchive = {
  path: ["databases", "fields", "archive"],
  summary: "Archive a field (Owner); its values are kept",
  example: "agenticid databases fields archive dbs_abc123 orders contact_email__email",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive",
      { path: readFieldPath(context) }
    );
    showAnswer(context, answer, () => `Archived ${answer.field.key}
`);
  }
};

// cli/src/commands/databases/fields/get.ts
var databasesFieldsGet = {
  path: ["databases", "fields", "get"],
  summary: "Show one field by its full key",
  example: "agenticid databases fields get dbs_abc123 orders contact_email__email",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readFieldPath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/fields/{field}", {
      path
    });
    showAnswer(context, answer, () => describeField(answer.field));
  }
};

// cli/src/databases/draw-field.ts
var FIELD_HEADER = ["KEY", "TYPE", "LABEL", "REQUIRED", "DEFAULT", "UPDATED-AT", ""];
function drawField(field) {
  return [
    field.key,
    field.type,
    field.label,
    field.required ? "yes" : "",
    String(field.default ?? ""),
    String(field.updatedAt),
    field.archived ? "archived" : ""
  ];
}

// cli/src/commands/databases/fields/list.ts
var databasesFieldsList = {
  path: ["databases", "fields", "list"],
  summary: "List a table's fields",
  example: "agenticid databases fields list dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [{ name: "archived", type: "boolean", description: "Include archived fields" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/fields", {
      path: readTablePath(context),
      query: { archived: isOn(context, "archived") ? "true" : void 0 }
    });
    showAnswer(context, answer, () => {
      const rows = answer.fields.map((field) => drawField(field));
      return drawList({ rows, header: FIELD_HEADER, empty: "No fields" });
    });
  }
};

// cli/src/flags/require-number.ts
function requireNumber(context, name, message) {
  const value = readNumber(context, name);
  if (value === void 0) throw usageError(`--${name} is required: ${message}`);
  return value;
}

// cli/src/commands/databases/fields/update.ts
var UPDATE = "PATCH /v1/databases/{id}/tables/{table}/fields/{field}";
var NO_VERSION = "read the field's updated-at with `databases fields get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one. Only --preview can go without it";
function checkFlags2(context) {
  checkPlainName(readText(context, "name") ?? "", "field");
  if (isOn(context, "required") && isOn(context, "optional")) {
    throw usageError("Give --required or --optional, not both");
  }
}
function readVersion(context) {
  return isOn(context, "preview") ? readNumber(context, "updated-at") : requireNumber(context, "updated-at", NO_VERSION);
}
async function readType(context) {
  const given = readText(context, "type");
  if (given !== void 0) return given;
  const path = readFieldPath(context);
  const { field } = await request(context, "GET /v1/databases/{id}/tables/{table}/fields/{field}", {
    path
  });
  return field.type;
}
async function readDefault2(context) {
  const text2 = readText(context, "default");
  return text2 === void 0 ? void 0 : readTypedValue(await readType(context), text2);
}
async function readChange(context) {
  checkFlags2(context);
  const updatedAt = readVersion(context);
  return {
    name: readText(context, "name"),
    type: readText(context, "type"),
    label: readText(context, "label"),
    required: isOn(context, "optional") ? false : readSwitch(context, "required"),
    default: await readDefault2(context),
    settings: readSettings(context),
    clearInvalid: readSwitch(context, "clear-invalid"),
    preview: readSwitch(context, "preview"),
    updatedAt
  };
}
function describeChange({ applied, field, impact }) {
  const { rows, invalid, rewrites, samples } = impact;
  const listed = samples.map(
    ({ id, value, message }) => `  ${id}  ${JSON.stringify(value)}  ${message}
`
  );
  return [
    `${applied ? "Changed" : "Preview, nothing changed"}: ${field.key}
`,
    `Impact   ${rows} rows, ${invalid} cannot be converted, ${rewrites} rewritten
`,
    ...listed,
    describeField(field)
  ].join("");
}
var databasesFieldsUpdate = {
  path: ["databases", "fields", "update"],
  summary: "Rename a field, change its type, label, rules or default (Owner); --preview only reports the effect on the rows",
  example: "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --updated-at 1765540800000",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, FIELD_ARGUMENT],
  flags: [
    {
      name: "name",
      type: "string",
      description: "The new bare name (never with `__`); the full key changes with it"
    },
    {
      name: "type",
      type: "string",
      description: `The new type: ${FIELD_TYPES.join(", ")}. Values are converted; the ones that cannot be are reported first`
    },
    { name: "label", type: "string", description: "The new label" },
    {
      name: "required",
      type: "boolean",
      description: "Every row needs a value (--optional to allow empty)"
    },
    { name: "optional", type: "boolean", description: "Rows may leave the field empty" },
    { name: "default", type: "string", description: "The new default value (`null` removes it)" },
    ...SETTINGS_FLAGS,
    {
      name: "clear-invalid",
      type: "boolean",
      description: "Empty the values that cannot be converted instead of refusing the change"
    },
    {
      name: "preview",
      type: "boolean",
      description: "Only report what would change (rows, invalid values, samples); change nothing. Needs no --updated-at"
    },
    {
      name: "updated-at",
      type: "number",
      description: "The field's updated-at you read with `fields get`. Required unless --preview; a different current value is refused (409 version_conflict)"
    }
  ],
  auth: true,
  run: async (context) => {
    const body = await readChange(context);
    const answer = await request(context, UPDATE, { path: readFieldPath(context), body });
    showAnswer(context, answer, () => describeChange(answer));
  }
};

// cli/src/commands/databases/fields/index.ts
var DATABASE_FIELDS_COMMANDS = [
  databasesFieldsList,
  databasesFieldsGet,
  databasesFieldsAdd,
  databasesFieldsUpdate,
  databasesFieldsArchive
];

// cli/src/output/write-size.ts
var KIB = 1024;
var MIB = 1048576;
function writeSize(bytes) {
  if (bytes === null) return "";
  if (bytes < KIB) return `${bytes} B`;
  if (bytes < MIB) return `${(bytes / KIB).toFixed(1)} KiB`;
  return `${(bytes / MIB).toFixed(1)} MiB`;
}

// cli/src/databases/describe-usage.ts
var GIB = 1073741824;
function writeStorage(bytes) {
  if (bytes === null) return "unknown";
  return bytes < GIB ? writeSize(bytes) : `${(bytes / GIB).toFixed(2)} GiB`;
}
function describeUsage(usage) {
  const { usedBytes, limitBytes, state, measuredAt } = usage;
  const measured = measuredAt === null ? "" : `, measured ${writeDate(measuredAt)}`;
  return `${writeStorage(usedBytes)} of ${writeStorage(limitBytes)} (${state}${measured})`;
}

// cli/src/databases/write-scope.ts
function writeScope({ scope }) {
  return scope.type === "team" ? `team ${scope.teamName ?? ""}`.trim() : "personal";
}

// cli/src/databases/describe-database.ts
function describeDatabase(database) {
  return drawCard({
    heading: database.name,
    fields: [
      ["Id", database.id],
      ["Status", database.status],
      ["Scope", writeScope(database)],
      ["Your role", database.role],
      ["Creator", database.creator.name],
      ["Storage", database.storage],
      ["Usage", describeUsage(database.usage)]
    ],
    text: database.description
  });
}

// cli/src/commands/databases/get.ts
var databasesGet = {
  path: ["databases", "get"],
  summary: "Show one database: your role, storage state and usage",
  example: "agenticid databases get dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}", { path });
    showAnswer(context, answer, () => describeDatabase(answer.database));
  }
};

// cli/src/teams/read-subject.ts
async function readSubject(context) {
  const agent = readFilledText(context, "agent");
  if (agent !== void 0) {
    return { subjectType: "agent", subjectId: await findAgentId(context, agent) };
  }
  const team = readFilledText(context, "team");
  if (team === void 0) return void 0;
  return { subjectType: "team", subjectId: await findTeamId(context, team) };
}

// cli/src/commands/databases/grants/grant.ts
var WHO = "Give --agent, --team, --user or --workspace (one of them)";
function checkReceiver(context) {
  const named = ["agent", "team", "user"].filter((name) => readText(context, name) !== void 0);
  if (named.length + (isOn(context, "workspace") ? 1 : 0) === 1) return;
  throw usageError(WHO);
}
async function findPersonId(context, person) {
  if (!person.includes("@")) return person;
  const path = { id: readArgument(context, 0) };
  const { people } = await request(context, "GET /v1/databases/{id}/candidates", { path });
  const email = person.trim().toLowerCase();
  const found = people.find((candidate) => candidate.email.toLowerCase() === email);
  if (found) return found.id;
  throw notFound(
    `No person "${person}" to share with. People must be members of this workspace who have signed in to AgenticID (see \`databases candidates\`)`
  );
}
async function readReceiver(context) {
  const subject = await readSubject(context);
  if (subject) return subject;
  const person = readFilledText(context, "user");
  if (person !== void 0) {
    return { subjectType: "user", subjectId: await findPersonId(context, person) };
  }
  if (!isOn(context, "workspace")) throw usageError(WHO);
  const path = { id: readArgument(context, 0) };
  const { workspace } = await request(context, "GET /v1/databases/{id}/candidates", { path });
  return { subjectType: "workspace", subjectId: workspace.id };
}
var databasesGrantsGrant = {
  path: ["databases", "grants", "grant"],
  summary: "Give an agent, an agent team, a person or the whole workspace a role (viewer, commenter, editor or owner) on a database (Owner)",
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
  positionals: [DATABASE_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "The agent: id (ag_\u2026) or slug" },
    {
      name: "team",
      type: "string",
      description: "The agent team: id (tm_\u2026) or exact name (All Agents grants every active agent)"
    },
    {
      name: "user",
      type: "string",
      description: "A person of the workspace: id (us_\u2026, see `databases candidates`) or email; they must be a workspace member who has signed in"
    },
    {
      name: "workspace",
      type: "boolean",
      description: "The whole workspace: every agent and every member"
    },
    { name: "role", type: "string", description: "viewer, commenter, editor or owner" }
  ],
  auth: true,
  run: async (context) => {
    checkReceiver(context);
    const role = requireText(context, "role");
    const answer = await request(context, "POST /v1/databases/{id}/grants", {
      path: { id: readArgument(context, 0) },
      body: { ...await readReceiver(context), role }
    });
    const { grant } = answer;
    showAnswer(context, answer, () => `${grant.subject.name} is ${grant.role} (${grant.id})
`);
  }
};

// cli/src/commands/databases/grants/list.ts
function writeSubject({ type, name, email = "", archived = false }) {
  if (type === "user") return email === "" ? name : `${name} <${email}>`;
  if (type === "workspace") return `${name} (every agent and every member)`;
  return archived ? `${name} (archived)` : name;
}
function drawGrant({ id, subject, role }) {
  const type = subject.type === "user" ? "person" : subject.type;
  return [id, type, writeSubject(subject), role];
}
var databasesGrantsList = {
  path: ["databases", "grants", "list"],
  summary: "List who can open a database and with which role (Owner)",
  example: "agenticid databases grants list dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/grants", { path });
    showAnswer(context, answer, () => {
      const rows = answer.grants.map((grant) => drawGrant(grant));
      const header = ["ID", "TYPE", "SUBJECT", "ROLE"];
      return drawList({ rows, header, empty: "No grants" });
    });
  }
};

// cli/src/commands/databases/grants/revoke.ts
var databasesGrantsRevoke = {
  path: ["databases", "grants", "revoke"],
  summary: "Take a grant away (Owner); the last Owner cannot be removed",
  example: "agenticid databases grants revoke dbs_abc123 dg_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    { name: "grant", description: "Grant id (dg_\u2026)", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/databases/{id}/grants/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) }
    });
    showAnswer(context, answer, () => `Revoked ${answer.id}
`);
  }
};

// cli/src/commands/databases/grants/update.ts
var databasesGrantsUpdate = {
  path: ["databases", "grants", "update"],
  summary: "Change the role of a grant (Owner); the last Owner cannot be demoted",
  example: "agenticid databases grants update dbs_abc123 dg_abc123 --role viewer",
  positionals: [
    DATABASE_ARGUMENT,
    {
      name: "grant",
      description: "Grant id (dg_\u2026, see `databases grants list`)",
      required: true
    }
  ],
  flags: [{ name: "role", type: "string", description: "viewer, commenter, editor or owner" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}/grants/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) },
      body: { role: requireText(context, "role") }
    });
    const { subject, role } = answer.grant;
    showAnswer(context, answer, () => `${subject.name} is now ${role}
`);
  }
};

// cli/src/commands/databases/grants/index.ts
var DATABASE_GRANTS_COMMANDS = [
  databasesGrantsList,
  databasesGrantsGrant,
  databasesGrantsUpdate,
  databasesGrantsRevoke
];

// cli/src/commands/databases/list.ts
function drawDatabase(database) {
  const { id, name, role, storage, status } = database;
  return [id, name, writeScope(database), role, storage, status];
}
var databasesList = {
  path: ["databases", "list"],
  summary: "List the databases you can open, with your role on each",
  example: "agenticid databases list",
  positionals: [],
  flags: [{ name: "archived", type: "boolean", description: "List archived databases instead" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases", {
      query: { archived: isOn(context, "archived") ? "true" : void 0 }
    });
    showAnswer(context, answer, () => {
      const rows = answer.databases.map((database) => drawDatabase(database));
      const header = ["ID", "NAME", "SCOPE", "YOUR ROLE", "STORAGE", "STATUS"];
      return drawList({ rows, header, empty: "No databases" });
    });
  }
};

// cli/src/commands/databases/navigation.ts
function drawTables({ id, state, tables }) {
  if (tables.length === 0) return [[id, state, "", ""]];
  return tables.map(({ key, label }) => [id, state, key, label]);
}
var databasesNavigation = {
  path: ["databases", "navigation"],
  summary: "List active table keys and labels across visible databases",
  example: "agenticid databases navigation --limit 25",
  positionals: [],
  flags: [
    {
      name: "database",
      type: "string",
      description: "Retry one database by id, without a cursor"
    },
    {
      name: "limit",
      type: "number",
      description: "Databases per page (default 25, at most 100)"
    },
    CURSOR_FLAG
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/navigation", {
      query: { databaseId: readText(context, "database"), ...readPage(context) }
    });
    showAnswer(context, answer, () => {
      const rows = answer.databases.flatMap((database) => drawTables(database));
      const header = ["Database", "State", "Table", "Label"];
      return drawList({ rows, header, empty: "No databases" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/databases/overview.ts
var databasesOverview = {
  path: ["databases", "overview"],
  summary: "Show every table with its number of fields and rows",
  example: "agenticid databases overview dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/overview", { path });
    showAnswer(context, answer, () => {
      const list = drawList({
        rows: answer.tables.map(({ key, label, fields, rows }) => [
          key,
          label,
          String(fields),
          String(rows)
        ]),
        header: ["KEY", "LABEL", "FIELDS", "ROWS"],
        empty: "No tables"
      });
      return `${list}Total ${answer.totals.tables} tables, ${answer.totals.rows} rows
`;
    });
  }
};

// cli/src/commands/databases/provision.ts
var databasesProvision = {
  path: ["databases", "provision"],
  summary: "Create the database's own storage again when it did not finish (Owner); safe to repeat",
  example: "agenticid databases provision dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "POST /v1/databases/{id}/provision", { path });
    const { name, storage } = answer.database;
    showAnswer(context, answer, () => `${name} storage: ${storage}
`);
  }
};

// cli/src/databases/describe-row.ts
var WIDTH4 = 30;
function describeRow({ id, version, archivedAt, data }) {
  const values = Object.entries(data).map(
    ([key, value]) => `${key.padEnd(WIDTH4)}${String(value ?? "")}`
  );
  const state = archivedAt === null ? "" : ", archived";
  return `${id}  (version ${version}${state})
${values.join("\n")}
`;
}

// backend/lib/shared/databases/parse-full-name.ts
var FULL = /^([a-z][a-z0-9]*(?:_[a-z0-9]+)*)__([a-z]+)$/;
var SUFFIX_TO_TYPE = new Map(
  FIELD_TYPES.map((type) => [SUFFIX[type], type])
);
function parseFullName(key) {
  const [, name = "", suffix = ""] = FULL.exec(key) ?? [];
  const type = SUFFIX_TO_TYPE.get(suffix);
  return type ? { name, type } : null;
}

// cli/src/databases/read-row-data.ts
var DATA_FLAGS = [
  {
    name: "data",
    type: "string",
    description: `The row as a JSON object with full field keys, like '{"units__integer": 12}'`
  },
  {
    name: "set",
    type: "repeat",
    description: "One value, <full key>=<value> (repeat the flag). Whole numbers and true/false follow the key's type; `null` empties the field"
  }
];
var NOT_AN_OBJECT = `--data must be a JSON object keyed by full field keys, like '{"units__integer": 12}'`;
function readPair(pair) {
  const at = pair.indexOf("=");
  if (at < 1) throw usageError(`--set needs <full key>=<value>, got "${pair}"`);
  const key = pair.slice(0, at).trim();
  return [key, readTypedValue(parseFullName(key)?.type, pair.slice(at + 1))];
}
function readRowData(context) {
  const data = readJsonFlag(context, "data", NOT_AN_OBJECT);
  const pairs2 = readList(context, "set").map((pair) => readPair(pair));
  return { ...data, ...Object.fromEntries(pairs2) };
}

// cli/src/commands/databases/rows/add.ts
var databasesRowsAdd = {
  path: ["databases", "rows", "add"],
  summary: "Add a row (Editor); values are keyed by full field keys, missing ones take their default",
  example: "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: DATA_FLAGS,
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/rows", {
      path: readTablePath(context),
      body: { data: readRowData(context) }
    });
    showAnswer(context, answer, () => `Added ${answer.row.id}
${describeRow(answer.row)}`);
  }
};

// cli/src/commands/databases/rows/archive.ts
var databasesRowsArchive = {
  path: ["databases", "rows", "archive"],
  summary: "Archive a row (Editor); it leaves the default list and keeps its timeline",
  example: "agenticid databases rows archive dbs_abc123 orders rec_abc123",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive",
      { path: readRowPath(context) }
    );
    showAnswer(context, answer, () => `Archived ${answer.row.id}
`);
  }
};

// cli/src/commands/databases/rows/get.ts
var databasesRowsGet = {
  path: ["databases", "rows", "get"],
  summary: "Show one row with its version",
  example: "agenticid databases rows get dbs_abc123 orders rec_abc123",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readRowPath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/rows/{row}", {
      path
    });
    showAnswer(context, answer, () => describeRow(answer.row));
  }
};

// cli/src/databases/draw-rows.ts
var LENGTH = 30;
function drawRows(rows) {
  if (rows.length === 0) return "No rows\n";
  const keys = [...new Set(rows.flatMap(({ data }) => Object.keys(data)))];
  const cells = rows.map(({ id, version, data }) => [
    id,
    String(version),
    ...keys.map((key) => clipText(String(data[key] ?? ""), LENGTH))
  ]);
  return drawTable(cells, ["ID", "VER", ...keys]);
}

// cli/src/databases/read-rows.ts
var MOST_PAGES = 1e4;
async function readOne(context, cursor) {
  const fields = readList(context, "fields");
  return request(context, "GET /v1/databases/{id}/tables/{table}/rows", {
    path: readTablePath(context),
    query: {
      limit: readNumber(context, "limit"),
      cursor,
      q: readText(context, "search"),
      sort: readText(context, "sort"),
      filter: readList(context, "filter"),
      fields: fields.join(","),
      archived: isOn(context, "archived") ? "true" : void 0
    }
  });
}
async function addPages(context, pages) {
  const cursor = pages.at(-1)?.next ?? "";
  if (cursor === "" || pages.length >= MOST_PAGES) return pages;
  pages.push(await readOne(context, cursor));
  return addPages(context, pages);
}
function joinLabels(pages) {
  const joined = {};
  for (const [field, labels] of pages.flatMap((page) => Object.entries(page.labels))) {
    joined[field] = { ...joined[field], ...labels };
  }
  return joined;
}
async function readRows(context) {
  const first = await readOne(context, readText(context, "cursor"));
  if (!isOn(context, "all")) return first;
  const pages = await addPages(context, [first]);
  const rows = pages.flatMap((page) => page.rows);
  return { rows, next: null, total: first.total, labels: joinLabels(pages) };
}

// cli/src/commands/databases/rows/list.ts
var FILTER_HELP = "Keep rows matching <full key>:<operator>[:<value>] (repeat the flag). Operators: eq, neq, gt, gte, lt, lte, contains, in (values separated by commas), empty, notempty";
var databasesRowsList = {
  path: ["databases", "rows", "list"],
  summary: "List a table's rows, with search, filters, sorting and paging",
  example: "agenticid databases rows list dbs_abc123 orders --filter units__integer:gte:10 --sort -created_at --limit 20",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    {
      name: "limit",
      type: "number",
      description: "How many per page (default 50, at most 200)"
    },
    CURSOR_FLAG,
    {
      name: "search",
      short: "q",
      type: "string",
      description: "Keep rows whose text fields contain this (up to 100 characters)"
    },
    {
      name: "sort",
      type: "string",
      description: "A full field key, created_at or updated_at; a leading `-` sorts descending"
    },
    { name: "filter", type: "repeat", description: FILTER_HELP },
    { name: "fields", type: "list", description: "Only these full keys (comma-separated)" },
    { name: "archived", type: "boolean", description: "List archived rows instead" },
    { name: "all", type: "boolean", description: "Follow the cursors and return every page" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await readRows(context);
    showAnswer(context, answer, () => {
      const total = answer.total === null ? "" : `${answer.total} matching
`;
      return drawRows(answer.rows) + total + describeNextPage(answer);
    });
  }
};

// cli/src/commands/databases/rows/update.ts
var NO_VERSION2 = "read the row's version with `databases rows get` (shown as `version`) and pass it back, so this update never replaces a newer edit";
var databasesRowsUpdate = {
  path: ["databases", "rows", "update"],
  summary: "Change a row (Editor); only the values you give change. --version (from `rows get`) refuses overwriting a newer change",
  example: "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [
    ...DATA_FLAGS,
    {
      name: "version",
      type: "number",
      description: "Required: the version you read with `rows get`; a different current version is refused (409 version_conflict)"
    }
  ],
  auth: true,
  run: async (context) => {
    const version = requireNumber(context, "version", NO_VERSION2);
    const answer = await request(context, "PATCH /v1/databases/{id}/tables/{table}/rows/{row}", {
      path: readRowPath(context),
      body: { data: readRowData(context), version }
    });
    showAnswer(context, answer, () => `Updated ${answer.row.id}
${describeRow(answer.row)}`);
  }
};

// cli/src/commands/databases/rows/index.ts
var DATABASE_ROWS_COMMANDS = [
  databasesRowsList,
  databasesRowsGet,
  databasesRowsAdd,
  databasesRowsUpdate,
  databasesRowsArchive
];

// cli/src/commands/databases/tables/archive.ts
var databasesTablesArchive = {
  path: ["databases", "tables", "archive"],
  summary: "Archive a table (Owner); its rows are kept",
  example: "agenticid databases tables archive dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readTablePath(context);
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/archive", {
      path
    });
    showAnswer(context, answer, () => `Archived table ${answer.table.key}
`);
  }
};

// cli/src/databases/describe-table.ts
function describeTable({ label, key, archived, updatedAt, fields }) {
  const rows = fields.map((field) => drawField(field));
  const heading = `${label} (${key})${archived ? " archived" : ""}`;
  return `${heading}
Updated-at ${updatedAt}
${drawTable(rows, FIELD_HEADER)}`;
}

// cli/src/databases/read-first-fields.ts
var NOT_A_LIST = `--fields-json must be a JSON list of fields, like '[{"name":"customer","type":"short_text"}]'`;
function readField(text2) {
  const [name = "", type = "", rule = "required", ...extra] = text2.split(":");
  const isRead = name !== "" && type !== "" && rule === "required" && extra.length === 0;
  if (!isRead) throw usageError(`--field needs <name>:<type>[:required], got "${text2}"`);
  checkPlainName(name, "field");
  return { name, type, required: text2.split(":").length > 2 ? true : void 0 };
}
function readJsonFields(text2) {
  const fields = parseJson2(text2);
  if (!Array.isArray(fields)) throw usageError(NOT_A_LIST);
  for (const field of fields) {
    if (isRecord(field) && typeof field.name === "string") checkPlainName(field.name, "field");
  }
  return fields;
}
function readFirstFields(context) {
  const json = readText(context, "fields-json");
  const given = readList(context, "field");
  if (json !== void 0 && given.length > 0) {
    throw usageError("Give --fields-json or --field, not both");
  }
  if (json !== void 0) return readJsonFields(json);
  return given.length > 0 ? given.map((text2) => readField(text2)) : void 0;
}

// cli/src/commands/databases/tables/create.ts
var databasesTablesCreate = {
  path: ["databases", "tables", "create"],
  summary: "Create a table, with its first fields if you like (Owner)",
  example: "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
  positionals: [DATABASE_ARGUMENT],
  flags: [
    {
      name: "key",
      type: "string",
      description: "The table's name: lower case letters, digits and single underscores, never `__`"
    },
    {
      name: "label",
      type: "string",
      description: "What the console shows (default: made from the key)"
    },
    {
      name: "field",
      type: "repeat",
      description: `A first field, <name>:<type>[:required] (repeat the flag). Types: ${FIELD_TYPES.join(", ")}. For choices or relations use --fields-json`
    },
    {
      name: "fields-json",
      type: "string",
      description: `The first fields as a JSON list, like '[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"}]}}]'`
    }
  ],
  auth: true,
  run: async (context) => {
    const key = requireText(context, "key");
    checkPlainName(key, "table");
    const answer = await requestUnchecked(context, "POST /v1/databases/{id}/tables", {
      path: { id: readArgument(context, 0) },
      body: { key, label: readText(context, "label"), fields: readFirstFields(context) }
    });
    const { table } = answer;
    showAnswer(context, answer, () => `Created table ${table.key}
${describeTable(table)}`);
  }
};

// cli/src/commands/databases/tables/get.ts
var databasesTablesGet = {
  path: ["databases", "tables", "get"],
  summary: "Show one table with its fields",
  example: "agenticid databases tables get dbs_abc123 orders",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readTablePath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}", { path });
    showAnswer(context, answer, () => describeTable(answer.table));
  }
};

// cli/src/commands/databases/tables/list.ts
function drawOne({ key, label, fields, updatedAt, archived }) {
  const active = fields.filter((field) => !field.archived).length;
  return [key, label, String(active), String(updatedAt), archived ? "archived" : ""];
}
var databasesTablesList = {
  path: ["databases", "tables", "list"],
  summary: "List a database's tables with their fields",
  example: "agenticid databases tables list dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/tables", { path });
    showAnswer(context, answer, () => {
      const rows = answer.tables.map((table) => drawOne(table));
      const header = ["KEY", "LABEL", "FIELDS", "UPDATED-AT", ""];
      return drawList({ rows, header, empty: "No tables" });
    });
  }
};

// cli/src/commands/databases/tables/update.ts
var NO_VERSION3 = "read the table's updated-at with `databases tables get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one";
var databasesTablesUpdate = {
  path: ["databases", "tables", "update"],
  summary: "Change a table's label (Owner). --updated-at (from `tables get`) refuses overwriting a newer change",
  example: 'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    { name: "label", type: "string", description: "The new label" },
    {
      name: "updated-at",
      type: "number",
      description: "Required: the table's updated-at you read with `tables get`; a different current value is refused (409 version_conflict)"
    }
  ],
  auth: true,
  run: async (context) => {
    const label = requireText(context, "label");
    const updatedAt = requireNumber(context, "updated-at", NO_VERSION3);
    const answer = await request(context, "PATCH /v1/databases/{id}/tables/{table}", {
      path: readTablePath(context),
      body: { label, updatedAt }
    });
    showAnswer(context, answer, () => describeTable(answer.table));
  }
};

// cli/src/commands/databases/tables/index.ts
var DATABASE_TABLES_COMMANDS = [
  databasesTablesList,
  databasesTablesGet,
  databasesTablesCreate,
  databasesTablesUpdate,
  databasesTablesArchive
];

// cli/src/databases/database-page-flags.ts
var DATABASE_PAGE_FLAGS = [
  { name: "limit", type: "number", description: "How many (default 50, at most 200)" },
  CURSOR_FLAG
];

// cli/src/commands/databases/timeline.ts
var COMMENT_LENGTH = 70;
var CHANGES_LENGTH = 60;
function drawEntry(entry) {
  const when = writeDate(entry.createdAt);
  if (entry.kind === "comment") {
    const edited = entry.editedAt === null ? "" : " (edited)";
    const text2 = `${clipText(entry.body, COMMENT_LENGTH)}${edited}`;
    return [entry.id, when, "comment", entry.author, text2];
  }
  const changes = clipText(JSON.stringify(entry.changes), CHANGES_LENGTH);
  const what = entry.changes.length > 0 ? `${entry.action} ${changes}` : entry.action;
  return [entry.id, when, "activity", entry.actor, what];
}
var databasesTimeline = {
  path: ["databases", "timeline"],
  summary: "Show a row's timeline: its comments and its changes, oldest first, with the counts",
  example: "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [
    { name: "filter", type: "string", description: "all, comments or activity (default: all)" },
    ...DATABASE_PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline",
      {
        path: readRowPath(context),
        query: { filter: readText(context, "filter"), ...readPage(context) }
      }
    );
    showAnswer(context, answer, () => {
      const { all, comments, activity } = answer.counts;
      const rows = answer.entries.map((entry) => drawEntry(entry));
      const header = ["ID", "WHEN", "KIND", "BY", "WHAT"];
      const list = drawList({ rows, header, empty: "Nothing yet" });
      const counts = `All ${all}, comments ${comments}, activity ${activity}`;
      return `${counts}
${list}${describeNextPage(answer)}`;
    });
  }
};

// cli/src/commands/databases/update.ts
var databasesUpdate = {
  path: ["databases", "update"],
  summary: "Rename a database or change its description (Owner)",
  example: 'agenticid databases update dbs_abc123 --name "Customer orders"',
  positionals: [DATABASE_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "The new name" },
    { name: "description", type: "string", description: "The new description" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}", {
      path: { id: readArgument(context, 0) },
      body: {
        name: readText(context, "name"),
        description: readText(context, "description")
      }
    });
    showAnswer(context, answer, () => describeDatabase(answer.database));
  }
};

// cli/src/commands/databases/usage.ts
var databasesUsage = {
  path: ["databases", "usage"],
  summary: "Show how much of the database's 10 GiB it uses",
  example: "agenticid databases usage dbs_abc123 --refresh",
  positionals: [DATABASE_ARGUMENT],
  flags: [
    {
      name: "refresh",
      type: "boolean",
      description: "Measure again now instead of using a measurement less than a minute old"
    }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/{id}/usage", {
      path: { id: readArgument(context, 0) },
      query: { refresh: isOn(context, "refresh") ? "true" : void 0 }
    });
    showAnswer(context, answer, () => `${describeUsage(answer.usage)}
`);
  }
};

// cli/src/commands/databases/index.ts
var DATABASES_COMMANDS = [
  databasesList,
  databasesNavigation,
  databasesCreate,
  databasesGet,
  databasesUpdate,
  databasesArchive,
  databasesProvision,
  databasesOverview,
  databasesUsage,
  ...DATABASE_TABLES_COMMANDS,
  ...DATABASE_FIELDS_COMMANDS,
  ...DATABASE_ROWS_COMMANDS,
  databasesTimeline,
  ...DATABASE_COMMENTS_COMMANDS,
  ...DATABASE_GRANTS_COMMANDS,
  databasesCandidates
];

// cli/src/drive/drive-arguments.ts
var DRIVE_ARGUMENT = {
  name: "drive",
  description: "Drive id (drv_\u2026) or its exact name; `My Drive` is yours",
  required: true
};
var NODE_ARGUMENT = {
  name: "node",
  description: "File or folder id (nd_\u2026, see `drive ls`)",
  required: true
};
var FOLDER_PAGE_FLAGS = [
  { name: "limit", type: "number", description: "How many (1 to 500)" },
  CURSOR_FLAG
];

// cli/src/drive/read-drive-id.ts
async function readDriveId(context) {
  const reference = readArgument(context, 0);
  if (reference.startsWith("drv_")) return reference;
  const { drives } = await request(context, "GET /v1/drives", {});
  const name = reference.toLowerCase();
  const [found, ...others] = drives.filter((drive) => drive.name.toLowerCase() === name);
  if (found && others.length === 0) return found.id;
  throw notFound(`No single drive named "${reference}" (use its id, which starts with drv_)`);
}

// cli/src/commands/drive/candidates.ts
var driveCandidates = {
  path: ["drive", "candidates"],
  summary: "List the agents and teams the owner can share the drive with or hand it to",
  example: "agenticid drive candidates Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}/candidates", { path });
    showAnswer(context, answer, () => {
      const teams = answer.teams.map(({ id, label }) => ["team", id, label]);
      const agents = answer.agents.map((agent) => ["agent", agent.id, writeAgent(agent)]);
      const header = ["TYPE", "ID", "NAME"];
      return drawList({ rows: [...teams, ...agents], header, empty: "Nobody to share with" });
    });
  }
};

// cli/src/commands/drive/create.ts
var driveCreate = {
  path: ["drive", "create"],
  summary: "Create a Shared Drive you own",
  example: 'agenticid drive create --name "Research"',
  positionals: [],
  flags: [{ name: "name", type: "string", description: "The drive's name" }],
  auth: true,
  run: async (context) => {
    const body = { name: requireText(context, "name") };
    const answer = await request(context, "POST /v1/drives", { body });
    const { name, id, storage } = answer.drive;
    showAnswer(context, answer, () => `Created ${name} (${id}), storage ${storage}
`);
  }
};

// cli/src/api/request-file.ts
async function requestFile(context, request2) {
  const response = await context.send({ ...request2, accept: "*/*" });
  return new Uint8Array(await response.arrayBuffer());
}

// cli/src/output/save-file.ts
async function saveFile(context, bytes) {
  const path = readFilledText(context, "out");
  if (path === void 0) {
    context.io.bytes(bytes);
    return;
  }
  await context.io.writeFile(path, bytes);
  const saved = { path, sizeBytes: bytes.length };
  showAnswer(context, saved, () => `Saved ${path} (${bytes.length} bytes)
`);
}

// cli/src/commands/drive/download.ts
var driveDownload = {
  path: ["drive", "download"],
  summary: "Download a file's bytes",
  example: "agenticid drive download Research nd_abc123 --out report.pdf",
  positionals: [DRIVE_ARGUMENT, NODE_ARGUMENT],
  flags: [
    {
      name: "out",
      type: "string",
      description: "Save to this path (otherwise the bytes go to standard output)"
    },
    {
      name: "range",
      type: "string",
      description: "Only these bytes, as an HTTP range, such as bytes=0-1023"
    },
    {
      name: "attachment",
      type: "boolean",
      description: "Ask for the download form instead of the inline preview"
    }
  ],
  auth: true,
  run: async (context) => {
    const range = readFilledText(context, "range");
    const file = writeOperationRequest("GET /v1/drives/{id}/files/{nodeId}/content", {
      path: { id: await readDriveId(context), nodeId: readArgument(context, 1) },
      query: { download: isOn(context, "attachment") ? "1" : void 0 }
    });
    const headers = range === void 0 ? void 0 : { range };
    await saveFile(context, await requestFile(context, { ...file, headers }));
  }
};

// cli/src/commands/drive/get.ts
function describeDrive({ name, id, kind, role, owner, storage }) {
  return drawCard({
    heading: name,
    fields: [
      ["Id", id],
      ["Kind", kind],
      ["Your role", role],
      ["Owner", owner.name],
      ["Storage", storage]
    ]
  });
}
var driveGet = {
  path: ["drive", "get"],
  summary: "Show one drive you can see, with your role on it",
  example: 'agenticid drive get "My Drive"',
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}", { path });
    showAnswer(context, answer, () => describeDrive(answer.drive));
  }
};

// cli/src/commands/drive/grants/list.ts
var HEADER2 = ["ID", "TYPE", "SUBJECT", "ROLE"];
function drawGrant2({ id, subject, role }) {
  const note = subject.archived === true ? " (archived)" : "";
  return [id, subject.type, `${subject.name}${note}`, role];
}
var driveGrantsList = {
  path: ["drive", "grants", "list"],
  summary: "Show who has access to a Shared Drive (owner)",
  example: "agenticid drive grants list Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "GET /v1/drives/{id}/grants", { path });
    showAnswer(context, answer, () => {
      const rows = answer.grants.map((grant) => drawGrant2(grant));
      const list = drawList({ rows, header: HEADER2, empty: "No grants" });
      return `Owner  ${answer.owner.name}
${list}`;
    });
  }
};

// cli/src/commands/drive/grants/remove.ts
var driveGrantsRemove = {
  path: ["drive", "grants", "remove"],
  summary: "Remove one grant (owner); the subject's other grants, such as through a team, stay",
  example: "agenticid drive grants remove Research gr_abc123",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "grant", description: "Grant id (see `drive grants list`)", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/drives/{id}/grants/{grantId}", {
      path: { id: await readDriveId(context), grantId: readArgument(context, 1) }
    });
    showAnswer(context, answer, () => "Removed\n");
  }
};

// cli/src/commands/drive/grants/set.ts
var WHO2 = "Give exactly one of --agent or --team";
function checkSubject(context) {
  const given = ["agent", "team"].filter((name) => readFilledText(context, name) !== void 0);
  if (given.length !== 1) throw usageError(WHO2);
}
function readRole(context) {
  const role = requireText(context, "role");
  if (role === "viewer" || role === "editor") return role;
  throw usageError("--role is viewer or editor");
}
var driveGrantsSet = {
  path: ["drive", "grants", "set"],
  summary: "Give an agent or an agent team access, or change its role (owner)",
  example: "agenticid drive grants set Research --agent ada --role editor",
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "The agent: an id, slug or address" },
    { name: "team", type: "string", description: "The agent team: an id or its exact name" },
    { name: "role", type: "string", description: "viewer or editor" }
  ],
  auth: true,
  run: async (context) => {
    checkSubject(context);
    const role = readRole(context);
    const subject = await readSubject(context);
    if (!subject) throw usageError(WHO2);
    const answer = await request(context, "PUT /v1/drives/{id}/grants", {
      path: { id: await readDriveId(context) },
      body: { ...subject, role }
    });
    const { grant } = answer;
    showAnswer(context, answer, () => `${grant.subject.name} is now ${grant.role} (${grant.id})
`);
  }
};

// cli/src/drive/read-node.ts
function readNode(node) {
  if (node !== null) return node;
  throw notFound("The API did not describe the file or folder");
}

// cli/src/commands/drive/info.ts
function describeNode({
  name,
  id,
  kind,
  contentType,
  size,
  updatedAt
}) {
  return drawCard({
    heading: name,
    fields: [
      ["Id", id],
      ["Kind", kind],
      ["Type", contentType ?? ""],
      ["Size", writeSize(size)],
      ["Updated", writeDate(updatedAt)]
    ]
  });
}
var driveInfo = {
  path: ["drive", "info"],
  summary: "Show one file's or folder's details",
  example: "agenticid drive info Research nd_abc123",
  positionals: [DRIVE_ARGUMENT, NODE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives/{id}/files/{nodeId}", {
      path: { id: await readDriveId(context), nodeId: readArgument(context, 1) }
    });
    showAnswer(context, answer, () => describeNode(readNode(answer.node)));
  }
};

// cli/src/commands/drive/list.ts
var HEADER3 = ["ID", "NAME", "KIND", "YOUR ROLE", "OWNER", "STORAGE"];
function drawDrive({ id, name, kind, role, owner, storage }) {
  return [id, name, kind, role, owner.name, storage];
}
var driveList = {
  path: ["drive", "list"],
  summary: "List your drives: My Drive first, then the Shared Drives you own or were given",
  example: "agenticid drive list",
  positionals: [],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives", {});
    showAnswer(
      context,
      answer,
      () => drawTable(
        answer.drives.map((drive) => drawDrive(drive)),
        HEADER3
      )
    );
  }
};

// cli/src/commands/drive/ls.ts
var HEADER4 = ["ID", "KIND", "NAME", "SIZE", "UPDATED"];
function drawNode(item) {
  const { id, kind, name, size, updatedAt } = readNode(item);
  return [id, kind, name, writeSize(size), writeDate(updatedAt)];
}
function drawFolder(folder) {
  const path = folder.path.map((item) => readNode(item).name).join("/");
  const rows = folder.items.map((item) => drawNode(item));
  const list = drawList({ rows, header: HEADER4, empty: "Empty" });
  return `/${path}
${list}${describeNextPage(folder)}`;
}
var driveLs = {
  path: ["drive", "ls"],
  summary: "List the folders and files of a folder, or of the drive's root",
  example: "agenticid drive ls Research --parent nd_abc123 --q report",
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
    {
      name: "q",
      type: "string",
      description: "Keep the names that contain this text, in this folder only"
    },
    ...FOLDER_PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives/{id}/nodes", {
      path: { id: await readDriveId(context) },
      query: {
        parent: readText(context, "parent"),
        q: readText(context, "q"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => drawFolder(answer));
  }
};

// cli/src/commands/drive/mkdir.ts
var driveMkdir = {
  path: ["drive", "mkdir"],
  summary: "Create a folder (owner or editor)",
  example: 'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "The folder's name" },
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/drives/{id}/folders", {
      path: { id: await readDriveId(context) },
      body: {
        name: requireText(context, "name"),
        parentId: readFilledText(context, "parent")
      }
    });
    showAnswer(context, answer, () => {
      const { name, id } = readNode(answer.node);
      return `Created folder ${name} (${id})
`;
    });
  }
};

// cli/src/commands/drive/provision.ts
var driveProvision = {
  path: ["drive", "provision"],
  summary: "Retry creating a drive's storage bucket (owner or editor); safe to repeat",
  example: "agenticid drive provision Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "POST /v1/drives/{id}/provision", { path });
    showAnswer(context, answer, () => `${answer.drive.name}: storage ${answer.drive.storage}
`);
  }
};

// cli/src/commands/drive/rename.ts
var driveRename = {
  path: ["drive", "rename"],
  summary: "Rename a Shared Drive (owner)",
  example: 'agenticid drive rename Research --name "Market research"',
  positionals: [DRIVE_ARGUMENT],
  flags: [{ name: "name", type: "string", description: "The new name" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/drives/{id}", {
      path: { id: await readDriveId(context) },
      body: { name: requireText(context, "name") }
    });
    showAnswer(context, answer, () => `Renamed to ${answer.drive.name}
`);
  }
};

// cli/src/commands/drive/transfer.ts
var NAME_LENGTH = 60;
var driveTransfer = {
  path: ["drive", "transfer"],
  summary: "Transfer a Shared Drive to another agent (owner); you keep Editor access",
  example: "agenticid drive transfer Research ada --yes",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "agent", description: "The new owner: an id, slug or address", required: true }
  ],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Transferring a drive's ownership");
    const answer = await request(context, "POST /v1/drives/{id}/transfer", {
      path: { id: await readDriveId(context) },
      body: { agentId: await findAgentId(context, readArgument(context, 1)) }
    });
    const { name, role } = answer.drive;
    showAnswer(
      context,
      answer,
      () => `Transferred ${clipText(name, NAME_LENGTH)}; your role is now ${role}
`
    );
  }
};

// cli/src/read-user-file.ts
async function readUserFile(io, path) {
  try {
    return await io.readFile(path);
  } catch {
    throw new CliError("usage", `Cannot read ${path}`, { exit: EXIT.usage });
  }
}

// cli/src/commands/drive/upload.ts
var driveUpload = {
  path: ["drive", "upload"],
  summary: "Upload a file from this computer (owner or editor; up to the API's size limit)",
  example: "agenticid drive upload Research ./report.pdf --parent nd_abc123 --name Q4.pdf",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "path", description: "The file to upload", required: true }
  ],
  flags: [
    {
      name: "name",
      type: "string",
      description: "The name in the drive (default: the file's own name)"
    },
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" }
  ],
  auth: true,
  run: async (context) => {
    const file = readArgument(context, 1);
    const bytes = await readUserFile(context.io, file);
    const name = readText(context, "name") ?? file.split("/").at(-1) ?? file;
    const answer = await request(context, "POST /v1/drives/{id}/files", {
      path: { id: await readDriveId(context) },
      query: { name, parent: readText(context, "parent") },
      bytes
    });
    showAnswer(context, answer, () => {
      const node = readNode(answer.node);
      return `Uploaded ${node.name} (${node.id}, ${writeSize(node.size)})
`;
    });
  }
};

// cli/src/commands/drive/index.ts
var DRIVE_COMMANDS = [
  driveList,
  driveCreate,
  driveGet,
  driveRename,
  driveProvision,
  driveLs,
  driveMkdir,
  driveUpload,
  driveInfo,
  driveDownload,
  driveGrantsList,
  driveGrantsSet,
  driveGrantsRemove,
  driveCandidates,
  driveTransfer
];

// cli/src/items/item-arguments.ts
var REF_ARGUMENT = {
  name: "ref",
  description: "An item reference (task/tk_\u2026, row/<database>/<table>/<row>, file/\u2026) or its permanent link",
  required: true
};
var REF_FLAG = {
  name: "ref",
  type: "string",
  description: "Only for a row comment kept in the database's own timeline (cm_\u2026): the row's reference"
};
var COMMENT_PAGE_FLAGS = [
  { name: "limit", type: "number", description: "Comments per page (default 50, at most 100)" },
  { name: "cursor", type: "string", description: "`next` from the previous page" }
];

// cli/src/items/read-reference.ts
function readReference({ parsed }) {
  const [reference = ""] = parsed.positionals;
  if (reference !== "") return reference;
  throw usageError("Give the item's reference or permanent link");
}

// cli/src/commands/items/comments/add.ts
var itemsCommentsAdd = {
  path: ["items", "comments", "add"],
  summary: "Comment on an item, or reply to a comment of the same item",
  example: 'agenticid items comments add task/tk_abc123 --body "Done, see the file" --reply-to ic_abc123',
  positionals: [REF_ARGUMENT],
  flags: [
    { name: "body", type: "string", description: "The comment text" },
    { name: "reply-to", type: "string", description: "The id of the comment to reply to" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/items/comments", {
      body: {
        ref: readReference(context),
        body: requireText(context, "body"),
        parentId: readFilledText(context, "reply-to")
      }
    });
    showAnswer(context, answer, () => `Added ${answer.comment.id}
`);
  }
};

// cli/src/commands/items/comments/edit.ts
var itemsCommentsEdit = {
  path: ["items", "comments", "edit"],
  summary: "Edit your comment",
  example: 'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
  positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
  flags: [{ name: "body", type: "string", description: "The new text" }, REF_FLAG],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/items/comments/{commentId}", {
      path: { commentId: readArgument(context, 0) },
      body: { body: requireText(context, "body"), ref: readFilledText(context, "ref") }
    });
    showAnswer(context, answer, () => `Edited ${answer.comment.id}
`);
  }
};

// cli/src/commands/items/comments/list.ts
var TEXT_LENGTH = 70;
var HEADER5 = ["ID", "REPLY TO", "WHEN", "BY", "COMMENT"];
function drawComment(comment) {
  const { id, parentId, createdAt, author, body, editedAt, removed } = comment;
  const text2 = `${clipText(body, TEXT_LENGTH)}${editedAt === null ? "" : " (edited)"}`;
  const replyTo = parentId === null ? "" : `  re ${parentId}`;
  return [id, replyTo, writeTime(createdAt), author.name, removed ? "(removed)" : text2];
}
var itemsCommentsList = {
  path: ["items", "comments", "list"],
  summary: "List the comments and replies on an item, oldest first",
  example: "agenticid items comments list task/tk_abc123 --limit 20",
  positionals: [REF_ARGUMENT],
  flags: COMMENT_PAGE_FLAGS,
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/items/comments", {
      query: { ref: readReference(context), ...readPage(context) }
    });
    showAnswer(context, answer, () => {
      const { title, url } = answer.item;
      const rows = answer.comments.map((comment) => drawComment(comment));
      const list = drawList({ rows, header: HEADER5, empty: "No comments" });
      return `${title}  ${url}
${list}${describeNextPage(answer)}`;
    });
  }
};

// cli/src/commands/items/comments/remove.ts
var itemsCommentsRemove = {
  path: ["items", "comments", "remove"],
  summary: "Remove your comment (replies stay in place)",
  example: "agenticid items comments remove ic_abc123 --yes",
  positionals: [{ name: "comment", description: "The comment id (ic_\u2026)", required: true }],
  flags: [REF_FLAG, YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Removing a comment");
    const answer = await request(context, "DELETE /v1/items/comments/{commentId}", {
      path: { commentId: readArgument(context, 0) },
      query: { ref: readText(context, "ref") }
    });
    showAnswer(context, answer, () => `Removed ${answer.id}
`);
  }
};

// cli/src/commands/items/resolve.ts
function describeItem(item) {
  const { parent, breadcrumbs, access } = item;
  return drawCard({
    heading: `${item.typeLabel}  ${item.title}`,
    fields: [
      ["Ref", item.ref],
      ["Link", item.url],
      ["Parent", `${parent.label} (${parent.ref ?? parent.path})`],
      ["Path", breadcrumbs.map(({ label }) => label).join(" > ")],
      ["Comment", access.comment ? "you may comment" : "read only"]
    ]
  });
}
var itemsResolve = {
  path: ["items", "resolve"],
  summary: "Open an item from its reference or permanent link: title, parent, breadcrumbs and whether you may comment",
  example: "agenticid items resolve https://app.agenticid.cloud/items/task/tk_abc123",
  positionals: [REF_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const query = { ref: readReference(context) };
    const answer = await request(context, "GET /v1/items/resolve", { query });
    showAnswer(context, answer, () => describeItem(answer.item));
  }
};

// cli/src/commands/items/index.ts
var ITEMS_COMMANDS = [
  itemsResolve,
  itemsCommentsList,
  itemsCommentsAdd,
  itemsCommentsEdit,
  itemsCommentsRemove
];

// cli/src/commands/keys/create.ts
async function saveKey2(context, agent, entry) {
  const config = await readConfig(context.io);
  const workspace = openWorkspace(config, context.workspace);
  workspace.agents = { ...workspace.agents, [agent]: entry };
  config.default_workspace ??= context.workspace;
  await writeConfig(context.io, config);
}
var keysCreate = {
  path: ["keys", "create"],
  summary: "Admin: add one named key without replacing existing keys",
  example: "agenticid keys create --agent billing --name Invoices",
  positionals: [],
  flags: [
    { name: "agent", type: "string", description: "Required agent id, slug or address" },
    { name: "name", type: "string", description: "Required label for the new key" },
    ROLE_FLAG,
    {
      name: "save",
      type: "boolean",
      description: "Save the new key in ~/.agenticid/config.yaml under the agent ID (in the current team) instead of printing it"
    }
  ],
  auth: true,
  run: async (context) => {
    const name = requireText(context, "name");
    const agent = await findAgentId(context, requireText(context, "agent"));
    const answer = await request(context, "POST /v1/agents/{id}/keys", {
      path: { id: agent },
      body: { name, role: readText(context, "role") }
    });
    const { key, apiKey } = answer;
    if (!isOn(context, "save")) {
      showAnswer(context, answer, () => `New key (shown once): ${key}
`);
      return;
    }
    await saveKey2(context, agent, { api_key: key, name });
    const { workspace } = context;
    showAnswer(
      context,
      { apiKey, saved: true, workspace, agent },
      () => `New key ${apiKey.prefix}\u2026 saved to workspace ${workspace}, agent ${agent}
`
    );
  }
};

// cli/src/commands/keys/list.ts
function writeUse({ revokedAt, lastUsedAt }) {
  if (revokedAt !== null) return "revoked";
  return lastUsedAt === null ? "never used" : `used ${writeTime(lastUsedAt)}`;
}
function drawKey(key) {
  const { id, name, agentId, prefix, scopes, createdAt } = key;
  const created = writeTime(createdAt);
  return [id, name, agentId, `${prefix}\u2026`, scopes.join(" "), created, writeUse(key)];
}
async function readKeys(context) {
  const agent = readFilledText(context, "agent");
  if (agent === void 0) return request(context, "GET /v1/keys", {});
  const path = { id: await findAgentId(context, agent) };
  return request(context, "GET /v1/agents/{id}/keys", { path });
}
var keysList = {
  path: ["keys", "list"],
  summary: "List key metadata for yourself or, as Admin, the workspace",
  example: "agenticid keys list",
  positionals: [],
  flags: [
    { name: "agent", type: "string", description: "Filter by agent (another requires Admin)" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await readKeys(context);
    showAnswer(
      context,
      answer,
      () => drawTable(
        answer.apiKeys.map((key) => drawKey(key)),
        ["ID", "NAME", "AGENT", "PREFIX", "SCOPES", "CREATED", "STATE"]
      )
    );
  }
};

// cli/src/commands/keys/revoke.ts
var keysRevoke = {
  path: ["keys", "revoke"],
  summary: "Revoke a key for good",
  example: "agenticid keys revoke key_abc123 --yes",
  positionals: [{ name: "id", description: "Key id (see `keys list`)", required: true }],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Revoking a key");
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "DELETE /v1/keys/{id}", { path });
    showAnswer(context, answer, () => `Revoked ${answer.apiKey.id}
`);
  }
};

// cli/src/sign-in/save-new-key.ts
function replaceKey(workspace, { keySource, agent }, key) {
  const entry = keySource === "agent" && agent !== null ? workspace.agents?.[agent] : void 0;
  if (entry) entry.api_key = key;
  else workspace.main_key = key;
}
async function saveNewKey(context, { agent, key, isOwn }) {
  if (context.keySource !== "agent" && context.keySource !== "main") return false;
  const config = await readConfig(context.io);
  const workspace = config.workspaces[context.workspace];
  if (!workspace || !isOwn && workspace.agents?.[agent] !== void 0) return false;
  if (isOwn) replaceKey(workspace, context, key);
  else workspace.agents = { ...workspace.agents, [agent]: { api_key: key } };
  await writeConfig(context.io, config);
  return true;
}

// cli/src/commands/keys/rotate.ts
var ACTIONS = {
  own: "Rotating a key (the current one stops working)",
  other: "Issuing a key for another agent (it is shown once)"
};
var keysRotate = {
  path: ["keys", "rotate"],
  summary: "Admin: replace the calling key. With --agent (another agent) it adds a key for that agent",
  example: "agenticid keys rotate   (or: agenticid keys rotate --agent billing-bot --yes)",
  positionals: [],
  flags: [
    YES_FLAG,
    {
      name: "agent",
      type: "string",
      description: "Issue a key for another agent (needs Admin; its other keys keep working); default is your own agent"
    }
  ],
  auth: true,
  run: async (context) => {
    const me = await request(context, "GET /v1/me", {});
    const other = readFilledText(context, "agent");
    const agent = other === void 0 ? me.agent.id : await findAgentId(context, other);
    const isOwn = agent === me.agent.id;
    confirmAction(context, isOwn ? ACTIONS.own : ACTIONS.other);
    const path = { id: agent };
    const answer = await requestUnchecked(context, "POST /v1/agents/{id}/keys", { path });
    const { key, apiKey } = answer;
    if (!await saveNewKey(context, { agent, key, isOwn })) {
      showAnswer(context, answer, () => `New key (shown once): ${key}
`);
      return;
    }
    const place = `workspace ${context.workspace}${isOwn ? "" : `, agent ${agent}`}`;
    showAnswer(
      context,
      { apiKey, saved: true },
      () => `New key ${apiKey.prefix}\u2026 saved to ${place}
`
    );
  }
};

// cli/src/commands/keys/index.ts
var KEYS_COMMANDS = [keysCreate, keysList, keysRotate, keysRevoke];

// cli/src/commands/mail/attachment.ts
var mailAttachment = {
  path: ["mail", "attachment"],
  summary: "Download one file of a message",
  example: "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
  positionals: [
    { name: "id", description: "Message id", required: true },
    { name: "attachmentId", description: "File id (see `mail read`)", required: true }
  ],
  flags: [
    {
      name: "out",
      type: "string",
      description: "Save to this path (otherwise the bytes go to standard output)"
    }
  ],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), attachmentId: readArgument(context, 1) };
    const name = "GET /v1/me/messages/{id}/attachments/{attachmentId}";
    const bytes = await requestFile(context, writeOperationRequest(name, { path }));
    await saveFile(context, bytes);
  }
};

// cli/src/output/write-person.ts
function writePerson(person) {
  if (!person) return "";
  return person.name === "" ? person.address : `${person.name} <${person.address}>`;
}

// cli/src/commands/mail/list.ts
var NAME_LENGTH2 = 32;
var SUBJECT_LENGTH = 60;
function readDirection(context) {
  const direction = readFilledText(context, "direction");
  if (direction === void 0 || direction === "in" || direction === "out") return direction;
  throw usageError("--direction is in or out");
}
function drawMessage({ id, at, direction, read, from, to, subject }) {
  const isSent = direction === "out";
  const received = read ? "read" : "NEW";
  return [
    id,
    writeTime(at),
    isSent ? "sent" : received,
    clipText(writePerson(isSent ? to[0] : from), NAME_LENGTH2),
    clipText(subject, SUBJECT_LENGTH)
  ];
}
var mailList = {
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
  run: async (context) => {
    const answer = await request(context, "GET /v1/me/messages", {
      query: {
        direction: readDirection(context),
        unread: isOn(context, "unread") ? "true" : void 0,
        thread: readText(context, "thread"),
        q: readText(context, "q"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      if (answer.messages.length === 0) return "No messages\n";
      const rows = answer.messages.map((message) => drawMessage(message));
      return drawTable(rows, ["ID", "WHEN", "", "WITH", "SUBJECT"]) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/mail/mark.ts
var mailMark = {
  path: ["mail", "mark"],
  summary: "Mark a received message read or unread",
  example: "agenticid mail mark msg_abc123 --unread",
  positionals: [{ name: "id", description: "Message id", required: true }],
  flags: [
    { name: "read", type: "boolean", description: "Mark it read (the default)" },
    { name: "unread", type: "boolean", description: "Mark it unread" }
  ],
  auth: true,
  run: async (context) => {
    if (isOn(context, "read") && isOn(context, "unread")) {
      throw usageError("Use --read or --unread, not both");
    }
    const answer = await request(context, "PATCH /v1/me/messages/{id}", {
      path: { id: readArgument(context, 0) },
      body: { read: !isOn(context, "unread") }
    });
    const { id, read } = answer.message;
    showAnswer(context, answer, () => `${id} is ${read ? "read" : "unread"}
`);
  }
};

// cli/src/output/write-people.ts
function writePeople(people) {
  return people.map((person) => writePerson(person)).join(", ");
}

// cli/src/commands/mail/read.ts
function describeFiles(files) {
  return files.map(({ filename, id, sizeBytes }) => `${filename} (${id}, ${sizeBytes} bytes)`).join(", ");
}
function describeMail(mail) {
  const fields = drawFields([
    ["From", writePerson(mail.from)],
    ["To", writePeople(mail.to)],
    ["Cc", skipEmpty(writePeople(mail.cc))],
    ["Date", writeTime(mail.at)],
    ["Subject", mail.subject],
    ["Thread", mail.threadId],
    ["Files", skipEmpty(describeFiles(mail.files))]
  ]);
  return `${fields}
${mail.body}
`;
}
var mailRead = {
  path: ["mail", "read"],
  summary: "Read one message",
  example: "agenticid mail read msg_abc123",
  positionals: [{ name: "id", description: "Message id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/me/messages/{id}", { path });
    showAnswer(context, answer, () => describeMail(answer.message));
  }
};

// cli/src/mail/body-flags.ts
var BODY_FLAGS = [
  {
    name: "text",
    type: "string",
    description: "Message text, or - to read it from standard input"
  },
  {
    name: "text-file",
    type: "string",
    description: "Read the message text from a file, or - for standard input"
  },
  { name: "html-file", type: "string", description: "Optional HTML version, read from a file" },
  {
    name: "attach",
    type: "list",
    description: "Attach a file (repeat the flag or separate paths with commas; 10 files, 10 MiB in all)"
  }
];

// cli/src/mail/describe-sent.ts
function describeSent({
  message,
  rejected
}) {
  const copies = message.cc.length > 0 ? ` (cc ${writePeople(message.cc)})` : "";
  const refused = rejected.map(({ address, code }) => `${address} (${code})`).join(", ");
  const note = refused === "" ? "" : `Not accepted: ${refused}
`;
  return `Sent ${message.id} to ${writePeople(message.to)}${copies}
Thread ${message.threadId}
${note}`;
}

// cli/src/output/write-base64.ts
function writeBase64(bytes) {
  return Buffer.from(bytes).toString("base64");
}

// cli/src/mail/file-types.ts
var TYPES = /* @__PURE__ */ new Map([
  ["txt", "text/plain"],
  ["md", "text/markdown"],
  ["csv", "text/csv"],
  ["json", "application/json"],
  ["html", "text/html"],
  ["pdf", "application/pdf"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"]
]);
function readFileType(filename) {
  return TYPES.get(filename.split(".").at(-1)?.toLowerCase() ?? "");
}

// cli/src/mail/read-attachment.ts
async function readAttachment(io, path) {
  const bytes = await readUserFile(io, path);
  const filename = path.split("/").at(-1) ?? path;
  return { filename, contentType: readFileType(filename), content: writeBase64(bytes) };
}

// cli/src/mail/read-message-text.ts
async function readTextFile(io, path) {
  return path === "-" ? io.stdin() : new TextDecoder().decode(await readUserFile(io, path));
}
async function readGivenText(context) {
  const text2 = readText(context, "text");
  const file = readText(context, "text-file");
  if (text2 !== void 0 && file !== void 0) {
    throw usageError("Use --text or --text-file, not both");
  }
  if (file !== void 0) return readTextFile(context.io, file);
  return text2 === "-" ? context.io.stdin() : text2;
}
async function readMessageText(context) {
  const text2 = await readGivenText(context);
  if (text2 !== void 0 && text2.trim() !== "") return text2;
  throw usageError("Give the message with --text, --text-file or `--text -` (standard input)");
}

// cli/src/mail/read-message-body.ts
async function readHtml(context) {
  const path = readFilledText(context, "html-file");
  if (path === void 0) return void 0;
  const html = new TextDecoder().decode(await readUserFile(context.io, path));
  return html === "" ? void 0 : html;
}
async function readMessageBody(context) {
  const text2 = await readMessageText(context);
  const html = await readHtml(context);
  const paths = readList(context, "attach");
  const attachments = await Promise.all(
    paths.map(async (path) => readAttachment(context.io, path))
  );
  return { text: text2, html, attachments: attachments.length > 0 ? attachments : void 0 };
}

// cli/src/commands/mail/reply.ts
var mailReply = {
  path: ["mail", "reply"],
  summary: "Answer a message in its thread",
  example: 'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
  positionals: [{ name: "id", description: "Id of the message to answer", required: true }],
  flags: [
    { name: "all", type: "boolean", description: "Also answer everyone else on the message" },
    ...BODY_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/me/messages/{id}/reply", {
      path: { id: readArgument(context, 0) },
      body: { replyAll: isOn(context, "all"), ...await readMessageBody(context) }
    });
    showAnswer(context, answer, () => describeSent(answer));
  }
};

// cli/src/commands/mail/send.ts
var mailSend = {
  path: ["mail", "send"],
  summary: "Send a new email from your own address",
  example: 'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
  positionals: [],
  flags: [
    {
      name: "to",
      type: "list",
      description: "Recipient (repeat the flag or separate with commas)"
    },
    { name: "cc", type: "list", description: "Cc recipient" },
    { name: "bcc", type: "list", description: "Bcc recipient" },
    { name: "subject", type: "string", description: "Subject (one line)" },
    ...BODY_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const to = readList(context, "to");
    if (to.length === 0) throw usageError("--to is required");
    const subject = requireText(context, "subject");
    const answer = await request(context, "POST /v1/me/messages", {
      body: {
        to,
        cc: readList(context, "cc"),
        bcc: readList(context, "bcc"),
        subject,
        ...await readMessageBody(context)
      }
    });
    showAnswer(context, answer, () => describeSent(answer));
  }
};

// cli/src/commands/mail/thread.ts
function describeMessage({ direction, at, id, from, to, body }) {
  const side = direction === "out" ? "sent" : "received";
  return `--- ${side} ${writeTime(at)}  ${id}
From ${writePerson(from)}
To   ${writePeople(to)}

${body}
`;
}
var mailThread = {
  path: ["mail", "thread"],
  summary: "Read a whole conversation, oldest message first",
  example: "agenticid mail thread msg_abc123",
  positionals: [{ name: "id", description: "Thread id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/me/threads/{id}", { path });
    const { messages } = answer.thread;
    showAnswer(
      context,
      answer,
      () => messages.map((message) => describeMessage(message)).join("\n")
    );
  }
};

// cli/src/commands/mail/threads.ts
var SUBJECT_LENGTH2 = 60;
function drawThread({ id, lastAt, messageCount, unreadCount, subject }) {
  const unread = unreadCount > 0 ? `${unreadCount} new` : "";
  const title = clipText(subject, SUBJECT_LENGTH2);
  return [id, writeTime(lastAt), String(messageCount), unread, title];
}
var mailThreads = {
  path: ["mail", "threads"],
  summary: "List your conversations, latest first",
  example: "agenticid mail threads --limit 5",
  positionals: [],
  flags: [
    { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
    { name: "cursor", type: "string", description: "The `next` value of the previous page" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/me/threads", { query: readPage(context) });
    showAnswer(context, answer, () => {
      if (answer.threads.length === 0) return "No conversations\n";
      const rows = answer.threads.map((thread) => drawThread(thread));
      return drawTable(rows, ["ID", "LAST", "MSGS", "UNREAD", "SUBJECT"]) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/mail/index.ts
var MAIL_COMMANDS = [
  mailList,
  mailRead,
  mailSend,
  mailReply,
  mailThreads,
  mailThread,
  mailMark,
  mailAttachment
];

// cli/src/commands/mcp/config.ts
function writeSnippets(url, key) {
  const headers = { Authorization: `Bearer ${key}` };
  return {
    openbot: {
      name: "agenticid",
      url,
      headers,
      note: "Save it as an MCP server in OpenBot (save_mcp_server) with this Authorization header"
    },
    "claude-code": `claude mcp add --transport http agenticid ${url} --header "Authorization: Bearer ${key}"`,
    json: { mcpServers: { agenticid: { type: "http", url, headers } } }
  };
}
function readSnippets(context) {
  const saved = isOn(context, "with-key") ? context.key : null;
  const snippets = writeSnippets(`${context.apiUrl}/mcp`, saved ?? "<your AgenticID key>");
  const format = readText(context, "format") ?? "all";
  const chosen = Object.entries(snippets).filter(([name]) => format === "all" || name === format);
  if (chosen.length === 0) throw usageError("--format is openbot, claude-code or json");
  return chosen;
}
function drawSnippet(name, snippet) {
  const text2 = typeof snippet === "string" ? `${snippet}
` : writeJson(snippet);
  return `# ${name}
${text2}`;
}
var mcpConfig = {
  path: ["mcp", "config"],
  summary: "Print how to connect an agent to its inbox over MCP",
  example: "agenticid mcp config --format claude-code",
  positionals: [],
  flags: [
    {
      name: "format",
      type: "string",
      description: "openbot, claude-code or json (default: all)"
    },
    {
      name: "with-key",
      type: "boolean",
      description: "Put your saved key in the snippet instead of a placeholder"
    }
  ],
  run: (context) => {
    const snippets = readSnippets(context);
    showAnswer(
      context,
      Object.fromEntries(snippets),
      () => snippets.map(([name, snippet]) => drawSnippet(name, snippet)).join("\n")
    );
  }
};

// cli/src/repos/repository-arguments.ts
var REPO_ARGUMENT = {
  name: "repository",
  description: "Repository id (rp_\u2026, see `repos list`)",
  required: true
};
var VERSION_FLAG = {
  name: "ref",
  type: "string",
  description: "A branch, tag or commit id (default: the default branch)"
};
var LIMIT_FLAG = {
  name: "limit",
  type: "number",
  description: "How many (at most 100)"
};

// cli/src/commands/repos/access/candidates.ts
var reposAccessCandidates = {
  path: ["repos", "access", "candidates"],
  summary: "The agents, teams and people a repository can be shared with (owner)",
  example: "agenticid repos access candidates rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/access/candidates", { path });
    showAnswer(context, answer, () => {
      const rows = [
        ...answer.agents.map(({ id, name }) => ["agent", id, name]),
        ...answer.teams.map(({ id, name }) => ["team", id, name]),
        ...answer.people.map(({ id, name, email }) => ["user", id, `${name} <${email}>`])
      ];
      return drawList({ rows, header: ["TYPE", "ID", "NAME"], empty: "Nobody to share with" });
    });
  }
};

// cli/src/repos/describe-access.ts
function describeAccess({ id, subject, role }) {
  return `${subject.name} (${subject.type}) has ${role}: ${id}
`;
}

// cli/src/repos/read-role.ts
function readRole2(context) {
  const role = requireText(context, "role");
  if (role === "read" || role === "write") return role;
  throw usageError("--role must be read or write");
}

// cli/src/commands/repos/access/grant.ts
var WHO3 = "Name exactly one of --agent, --team or --user";
async function findPersonId2(context, person) {
  if (person.startsWith("us_")) return person;
  const path = { id: readArgument(context, 0) };
  const { people } = await request(context, "GET /v1/repos/{id}/access/candidates", { path });
  const email = person.toLowerCase();
  const found = people.find((candidate) => candidate.email.toLowerCase() === email);
  if (found) return found.id;
  throw notFound(`No person "${person}" to share with (they must be a member who has signed in)`);
}
async function readPerson(context) {
  const person = readText(context, "user");
  if (person === void 0) throw usageError(WHO3);
  return { subjectType: "user", subjectId: await findPersonId2(context, person) };
}
async function readReceiver2(context) {
  const given = ["agent", "team", "user"].filter((name) => readText(context, name) !== void 0);
  if (given.length !== 1) throw usageError(WHO3);
  return await readSubject(context) ?? readPerson(context);
}
var reposAccessGrant = {
  path: ["repos", "access", "grant"],
  summary: "Give an agent, team or person Read or Write (owner)",
  example: [
    "agenticid repos access grant rp_abc123 --agent ada --role read",
    "agenticid repos access grant rp_abc123 --team Finance --role write",
    "agenticid repos access grant rp_abc123 --user ada@example.com --role read"
  ].join("\n"),
  positionals: [REPO_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "Agent id, slug or address" },
    { name: "team", type: "string", description: 'Team id or name, like "All Agents"' },
    { name: "user", type: "string", description: "A person: user id (us_\u2026) or email" },
    { name: "role", type: "string", description: "read or write" }
  ],
  auth: true,
  run: async (context) => {
    const role = readRole2(context);
    const answer = await request(context, "POST /v1/repos/{id}/access", {
      path: { id: readArgument(context, 0) },
      body: { ...await readReceiver2(context), role }
    });
    showAnswer(context, answer, () => describeAccess(answer.grant));
  }
};

// cli/src/commands/repos/access/list.ts
var reposAccessList = {
  path: ["repos", "access", "list"],
  summary: "Who has access to a repository (owner)",
  example: "agenticid repos access list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/access", { path });
    showAnswer(context, answer, () => {
      const list = drawList({
        rows: answer.access.map(({ id, subject, role }) => [id, subject.name, subject.type, role]),
        header: ["GRANT", "NAME", "TYPE", "ROLE"],
        empty: "Not shared"
      });
      return `Owner ${answer.owner.name}
${list}`;
    });
  }
};

// cli/src/commands/repos/access/revoke.ts
var reposAccessRevoke = {
  path: ["repos", "access", "revoke"],
  summary: "Remove a grant (owner)",
  example: "agenticid repos access revoke rp_abc123 rg_abc123",
  positionals: [REPO_ARGUMENT, { name: "grant", description: "Grant id (rg_\u2026)", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), grantId: readArgument(context, 1) };
    const answer = await request(context, "DELETE /v1/repos/{id}/access/{grantId}", { path });
    showAnswer(context, answer, () => `Removed ${answer.id}
`);
  }
};

// cli/src/commands/repos/access/update.ts
var reposAccessUpdate = {
  path: ["repos", "access", "update"],
  summary: "Change a grant between Read and Write (owner)",
  example: "agenticid repos access update rp_abc123 rg_abc123 --role read",
  positionals: [
    REPO_ARGUMENT,
    { name: "grant", description: "Grant id (rg_\u2026, see `repos access list`)", required: true }
  ],
  flags: [{ name: "role", type: "string", description: "read or write" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/repos/{id}/access/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) },
      body: { role: readRole2(context) }
    });
    showAnswer(context, answer, () => describeAccess(answer.grant));
  }
};

// cli/src/commands/repos/activity.ts
var TO_THE_MINUTE = 16;
function drawEvent3({ at, title, actor, subject, detail }) {
  const when = at.replace("T", " ").slice(0, TO_THE_MINUTE);
  const about = [subject?.name ?? "", detail].filter((text2) => text2 !== "");
  return [when, title, actor.name, about.join(" \xB7 ")];
}
var reposActivity = {
  path: ["repos", "activity"],
  summary: "What happened to a repository, as far as you may see it",
  example: "agenticid repos activity rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [
    LIMIT_FLAG,
    { name: "cursor", type: "string", description: "The `next` value of the previous page" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/activity", {
      path: { id: readArgument(context, 0) },
      query: readPage(context)
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent3(event));
      const header = ["WHEN", "WHAT", "BY", "ABOUT"];
      return drawList({ rows, header, empty: "Nothing yet" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/repos/branches/list.ts
var SHORT_ID = 7;
var reposBranchesList = {
  path: ["repos", "branches", "list"],
  summary: "List a repository's branches (Read)",
  example: "agenticid repos branches list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/branches", { path });
    showAnswer(
      context,
      answer,
      () => drawList({
        rows: answer.branches.map((branch) => [
          branch.name,
          branch.sha.slice(0, SHORT_ID),
          branch.default ? "default" : ""
        ]),
        header: ["BRANCH", "COMMIT", ""],
        empty: "No branches yet"
      })
    );
  }
};

// cli/src/commands/repos/commits/get.ts
var WIDTH5 = 9;
function describeCommit(commit) {
  const { sha, author, authoredAt, message, changes, changesTruncated } = commit;
  const files = changes.map(({ change, path }) => `${change.padEnd(WIDTH5)}${path}`).join("\n");
  return [
    `commit ${sha}`,
    `Author  ${author.name} <${author.email}>`,
    `Date    ${writeDate(authoredAt)}`,
    "",
    message.trim(),
    "",
    `${files}${changesTruncated ? "\n(more files not shown)" : ""}
`
  ].join("\n");
}
var reposCommitsGet = {
  path: ["repos", "commits", "get"],
  summary: "One commit (Read)",
  example: "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
  positionals: [
    REPO_ARGUMENT,
    { name: "sha", description: "The full 40 character commit id", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), sha: readArgument(context, 1) };
    const answer = await request(context, "GET /v1/repos/{id}/commits/{sha}", { path });
    showAnswer(context, answer, () => describeCommit(answer.commit));
  }
};

// cli/src/repos/clip-first-line.ts
var LENGTH2 = 72;
function clipFirstLine(message) {
  return clipText(message.split("\n")[0] ?? "", LENGTH2);
}

// cli/src/commands/repos/commits/list.ts
var SHORT_ID2 = 7;
function drawCommit({ sha, author, authoredAt, message }) {
  return [sha.slice(0, SHORT_ID2), author.name, writeDate(authoredAt), clipFirstLine(message)];
}
var reposCommitsList = {
  path: ["repos", "commits", "list"],
  summary: "List commits, newest first (Read)",
  example: "agenticid repos commits list rp_abc123 --ref main --limit 20",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    LIMIT_FLAG,
    {
      name: "offset",
      type: "number",
      description: "Skip this many (the `next` value of the previous page)"
    }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/commits", {
      path: { id: readArgument(context, 0) },
      query: {
        ref: readText(context, "ref"),
        limit: readNumber(context, "limit"),
        offset: readNumber(context, "offset")
      }
    });
    showAnswer(context, answer, () => {
      const commits = answer.commits.filter((commit) => commit !== null);
      const rows = commits.map((commit) => drawCommit(commit));
      const header = ["COMMIT", "AUTHOR", "WHEN", "MESSAGE"];
      const more = answer.next === null ? "" : `More: --offset ${answer.next}
`;
      return drawList({ rows, header, empty: "No commits yet" }) + more;
    });
  }
};

// cli/src/commands/repos/connect.ts
var WIDTH6 = 10;
function describeConnection(connection) {
  const { cloneUrl, username, password, tokenScopes, commands: commands2 } = connection;
  const fields = drawFields(
    [
      ["Remote", cloneUrl],
      ["Username", username],
      ["Password", password],
      ["Scopes", tokenScopes.join(", ")]
    ],
    WIDTH6
  );
  return `${fields}
${commands2.clone}
# or, with the token in AGENTICID_GIT_TOKEN:
${commands2.cloneWithToken}
`;
}
var reposConnect = {
  path: ["repos", "connect"],
  summary: "How to connect to a repository with Git (Read)",
  example: "agenticid repos connect rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/connection", { path });
    showAnswer(context, answer, () => describeConnection(answer.connection));
  }
};

// cli/src/repos/describe-repository.ts
function describeRepository(repository) {
  const { name, id, description, owner, role, defaultBranch, url, cloneUrl } = repository;
  const about = description === "" ? "" : `
${description}`;
  return drawCard({
    heading: `${name}  (${id})${about}`,
    fields: [
      ["Owner", owner.name],
      ["You", role],
      ["Branch", defaultBranch],
      ["Link", url],
      ["Clone", cloneUrl]
    ]
  });
}

// cli/src/commands/repos/create.ts
var reposCreate = {
  path: ["repos", "create"],
  summary: "Create a private Git repository",
  example: 'agenticid repos create warehouse-sync --description "Nightly stock sync"',
  positionals: [
    {
      name: "name",
      description: "Letters, digits, dots, dashes and underscores",
      required: true
    }
  ],
  flags: [{ name: "description", type: "string", description: "What it is for" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/repos", {
      body: {
        name: readArgument(context, 0),
        description: readText(context, "description")
      }
    });
    showAnswer(context, answer, () => describeRepository(answer.repository));
  }
};

// cli/src/commands/repos/download.ts
var reposDownload = {
  path: ["repos", "download"],
  summary: "Stream a repository file to disk, including files above the JSON preview limit",
  example: "agenticid repos download rp_abc123 --path README.md --out README.md",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    { name: "path", type: "string", description: "File path" },
    { name: "out", type: "string", description: "Destination file" },
    { name: "range", type: "string", description: "Byte range, for example bytes=0-1023" }
  ],
  run: async (context) => {
    const out = requireText(context, "out");
    const range = readFilledText(context, "range");
    const file = writeOperationRequest("GET /v1/repos/{id}/content", {
      path: { id: readArgument(context, 0) },
      query: { path: requireText(context, "path"), ref: readText(context, "ref") }
    });
    const headers = range === void 0 ? void 0 : { range };
    await context.io.writeFile(out, await requestFile(context, { ...file, headers }));
    context.io.out(`${JSON.stringify({ file: out })}
`);
  }
};

// cli/src/commands/repos/files/get.ts
function describeFile({ path, size, encoding, content }) {
  if (content === null) return `${path} is ${size} bytes: clone the repository to read it
`;
  if (encoding === "base64") {
    return `${path} is binary, ${size} bytes (use --json for its base64)
`;
  }
  return content;
}
var reposFilesGet = {
  path: ["repos", "files", "get"],
  summary: "Print a file (Read)",
  example: "agenticid repos files get rp_abc123 README.md",
  positionals: [
    REPO_ARGUMENT,
    { name: "path", description: "The file, like src/index.ts", required: true }
  ],
  flags: [VERSION_FLAG],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/file", {
      path: { id: readArgument(context, 0) },
      query: { path: readArgument(context, 1), ref: readText(context, "ref") }
    });
    showAnswer(context, answer, () => describeFile(answer.file));
  }
};

// cli/src/commands/repos/files/list.ts
function drawEntry2({ name, type, lastCommit }) {
  const title = type === "folder" ? `${name}/` : name;
  return [title, lastCommit === null ? "" : clipFirstLine(lastCommit.message)];
}
var reposFilesList = {
  path: ["repos", "files", "list"],
  summary: "List the files of a folder, at a branch or commit (Read)",
  example: "agenticid repos files list rp_abc123 --path src",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    { name: "path", type: "string", description: "A folder (default: the root)" }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/files", {
      path: { id: readArgument(context, 0) },
      query: { ref: readText(context, "ref"), path: readText(context, "path") }
    });
    showAnswer(context, answer, () => {
      const rows = answer.entries.map((entry) => drawEntry2(entry));
      const empty = answer.commit ? "No files" : "This repository is empty";
      return drawList({ rows, header: ["NAME", "LAST COMMIT"], empty });
    });
  }
};

// cli/src/commands/repos/get.ts
var reposGet = {
  path: ["repos", "get"],
  summary: "One repository, your role and its links (Read)",
  example: "agenticid repos get rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}", { path });
    showAnswer(context, answer, () => describeRepository(answer.repository));
  }
};

// cli/src/commands/repos/list.ts
var reposList = {
  path: ["repos", "list"],
  summary: "List your Git repositories and those shared with you",
  example: "agenticid repos list --scope shared",
  positionals: [],
  flags: [{ name: "scope", type: "string", description: "mine or shared (default: both)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos", {
      query: { scope: readText(context, "scope") }
    });
    showAnswer(
      context,
      answer,
      () => drawList({
        rows: answer.repositories.map(({ id, name, role, owner }) => [id, name, role, owner.name]),
        header: ["ID", "NAME", "ROLE", "OWNER"],
        empty: "No repositories"
      })
    );
  }
};

// cli/src/commands/repos/tokens/create.ts
function describeToken({ secret, token }) {
  return `${secret}

Shown once. Use it as the Git password (any username). It expires ${writeDate(token.expiresAt)}.
`;
}
var reposTokensCreate = {
  path: ["repos", "tokens", "create"],
  summary: "Create a Git token for yourself; its secret is printed once",
  example: "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
  positionals: [REPO_ARGUMENT],
  flags: [
    {
      name: "scope",
      type: "string",
      description: "read (clone, fetch, pull) or write (also push)"
    },
    { name: "expires-in", type: "number", description: "Seconds, 60 to 7776000 (default 86400)" }
  ],
  auth: true,
  run: async (context) => {
    const scope = requireText(context, "scope");
    if (scope !== "read" && scope !== "write") throw usageError("--scope must be read or write");
    const answer = await request(context, "POST /v1/repos/{id}/tokens", {
      path: { id: readArgument(context, 0) },
      body: { scope, expiresIn: readNumber(context, "expires-in") }
    });
    showAnswer(context, answer, () => describeToken(answer));
  }
};

// cli/src/commands/repos/tokens/list.ts
function drawToken({ id, prefix, scope, status, expiresAt }) {
  return [id, prefix, scope, status, writeDate(expiresAt)];
}
var reposTokensList = {
  path: ["repos", "tokens", "list"],
  summary: "Your Git tokens for a repository (never anyone else's)",
  example: "agenticid repos tokens list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/tokens", { path });
    showAnswer(context, answer, () => {
      const rows = answer.tokens.map((token) => drawToken(token));
      const header = ["ID", "TOKEN", "SCOPE", "STATUS", "EXPIRES"];
      return drawList({ rows, header, empty: "No tokens yet" });
    });
  }
};

// cli/src/commands/repos/tokens/revoke.ts
var reposTokensRevoke = {
  path: ["repos", "tokens", "revoke"],
  summary: "Revoke one of your Git tokens",
  example: "agenticid repos tokens revoke rp_abc123 rt_abc123",
  positionals: [
    REPO_ARGUMENT,
    { name: "token", description: "Token id (rt_\u2026, see `repos tokens list`)", required: true }
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), tokenId: readArgument(context, 1) };
    const answer = await request(context, "DELETE /v1/repos/{id}/tokens/{tokenId}", { path });
    showAnswer(context, answer, () => `Revoked ${answer.id}
`);
  }
};

// cli/src/commands/repos/index.ts
var REPOS_COMMANDS = [
  reposList,
  reposCreate,
  reposGet,
  reposConnect,
  reposBranchesList,
  reposFilesList,
  reposDownload,
  reposFilesGet,
  reposCommitsList,
  reposCommitsGet,
  reposAccessList,
  reposAccessCandidates,
  reposAccessGrant,
  reposAccessUpdate,
  reposAccessRevoke,
  reposTokensList,
  reposTokensCreate,
  reposTokensRevoke,
  reposActivity
];

// cli/src/commands/search.ts
var TITLE_LENGTH3 = 40;
var HEADER6 = ["TYPE", "TITLE", "IN", "CHANGED", "LINK"];
function drawResult({ typeLabel, title, path, date, url }) {
  const place = path.map(({ label }) => label).join(" > ");
  const changed = date === null ? "" : writeTime(date);
  return [typeLabel, clipText(title, TITLE_LENGTH3), clipText(place, TITLE_LENGTH3), changed, url];
}
function drawResults(results) {
  if (results.length === 0) return "No results\n";
  const rows = results.map((result) => drawResult(result));
  const snippets = results.map(
    ({ title, snippet }) => `
${clipText(title, TITLE_LENGTH3)}: ${snippet}`
  );
  return `${drawTable(rows, HEADER6)}${snippets.join("")}
`;
}
var searchCommand = {
  path: ["search"],
  summary: "Search drive files, mail, database rows, tasks, calendar events and agents you may open, by keyword and meaning",
  example: 'agenticid search "invoice from March" --in drive --limit 10',
  positionals: [
    {
      name: "query",
      description: "What to look for. Quote it when it has spaces. A typed in:<scope> works too",
      required: true
    }
  ],
  flags: [
    {
      name: "in",
      type: "string",
      description: "Where: all (default), drive, inbox, databases, tasks, calendar, agents, or the reference or link of a drive, folder, database, table, task list, calendar or inbox"
    },
    { name: "limit", type: "number", description: "Results per page (default 20, at most 50)" },
    {
      name: "cursor",
      type: "string",
      description: "`next` from the previous page of the same search"
    }
  ],
  auth: true,
  run: async (context) => {
    const text2 = (context.parsed.positionals[0] ?? "").trim();
    if (text2 === "") throw usageError("Give something to search for");
    const answer = await request(context, "GET /v1/search", {
      query: { query: text2, scope: readText(context, "in"), ...readPage(context) }
    });
    showAnswer(context, answer, () => {
      const results = drawResults(answer.results);
      return `Searching ${answer.scope.label}
${results}${describeNextPage(answer)}`;
    });
  }
};

// cli/src/planning/read-clearable.ts
var NOTHING = /^(?:none|unassigned|)$/iu;
function readClearable(context, name) {
  const value = readText(context, name);
  return value !== void 0 && NOTHING.test(value) ? null : value;
}

// cli/src/tasks/read-task.ts
function readTask(context) {
  return {
    title: readText(context, "title"),
    notes: readText(context, "notes"),
    assignee: readClearable(context, "assignee"),
    dueDate: readClearable(context, "due"),
    status: readText(context, "status"),
    priority: readText(context, "priority")
  };
}

// cli/src/tasks/task-flags.ts
var TASK_FLAGS = [
  { name: "title", type: "string", description: "Task title" },
  { name: "notes", type: "string", description: "Notes" },
  {
    name: "assignee",
    type: "string",
    description: "Agent id or slug; `none` for Unassigned. Shared list: an active member of its team. Personal list: its owner"
  },
  { name: "due", type: "string", description: "Due day, YYYY-MM-DD; `none` to clear" },
  { name: "status", type: "string", description: "todo, in_progress or done" },
  { name: "priority", type: "string", description: "low, normal, high or urgent" }
];

// cli/src/commands/tasks/create.ts
var tasksCreate = {
  path: ["tasks", "create"],
  summary: "Add a task to a list",
  example: 'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high',
  positionals: [],
  flags: [AGENT, { name: "list", type: "string", description: "The list (tl_\u2026)" }, ...TASK_FLAGS],
  auth: true,
  run: async (context) => {
    const needed = { title: requireText(context, "title"), list: requireText(context, "list") };
    const answer = await request(context, "POST /v1/tasks", {
      query: readOwner(context),
      body: { ...readTask(context), ...needed }
    });
    showAnswer(context, answer, () => `Created ${answer.task.title} (${answer.task.id})
`);
  }
};

// cli/src/tasks/task-arguments.ts
var TASK_ARGUMENT = {
  name: "task",
  description: "Task id (tk_\u2026)",
  required: true
};
var LIST_ARGUMENT = {
  name: "list",
  description: "List id (tl_\u2026)",
  required: true
};

// cli/src/commands/tasks/delete.ts
var tasksDelete = {
  path: ["tasks", "delete"],
  summary: "Delete a task",
  example: "agenticid tasks delete tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    showAnswer(context, answer, () => "Deleted\n");
  }
};

// cli/src/tasks/change-status.ts
async function changeStatus(context, status) {
  return request(context, "PATCH /v1/tasks/{id}", {
    path: { id: readArgument(context, 0) },
    query: readOwner(context),
    body: { status }
  });
}

// cli/src/commands/tasks/done.ts
var tasksDone = {
  path: ["tasks", "done"],
  summary: "Mark a task done (the same as `tasks update --status done`)",
  example: "agenticid tasks done tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await changeStatus(context, "done");
    showAnswer(context, answer, () => `Done: ${answer.task.title}
`);
  }
};

// cli/src/commands/tasks/get.ts
var WIDTH7 = 9;
function describeTask(task) {
  return drawCard({
    heading: task.title,
    width: WIDTH7,
    fields: [
      ["Id", task.id],
      ["List", `${task.list.name} (${task.list.access})`],
      ["Status", task.status],
      ["Priority", task.priority],
      ["Due", task.dueDate ?? "none"],
      ["Assignee", writeAgent(task.assignee, "unassigned")]
    ],
    text: task.notes
  });
}
var tasksGet = {
  path: ["tasks", "get"],
  summary: "Show one task",
  example: "agenticid tasks get tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const { task } = await request(context, "GET /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    showAnswer(context, { task }, () => describeTask(task));
  }
};

// cli/src/commands/tasks/list.ts
var TITLE_LENGTH4 = 50;
var HEADER7 = ["ID", "", "TASK", "DUE", "PRIORITY", "STATUS", "ASSIGNEE", "LIST"];
function drawTask({ id, done, title, dueDate, priority, status, assignee, list }) {
  const box = done ? "[x]" : "[ ]";
  const name = clipText(title, TITLE_LENGTH4);
  const who = assignee?.slug ?? "unassigned";
  return [id, box, name, dueDate ?? "", priority, status, who, list.name];
}
var tasksList = {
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
    {
      name: "assignee",
      type: "string",
      description: "Agent id or slug, or `none` for Unassigned"
    },
    { name: "priority", type: "string", description: "low, normal, high or urgent" },
    { name: "due-from", type: "string", description: "Due on or after this day (YYYY-MM-DD)" },
    { name: "due-to", type: "string", description: "Due on or before this day (YYYY-MM-DD)" },
    ...LONG_PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks", {
      query: {
        ...readOwner(context),
        list: readText(context, "list"),
        state: readText(context, "state"),
        status: readText(context, "status"),
        q: readText(context, "q"),
        assignee: readText(context, "assignee"),
        priority: readText(context, "priority"),
        dueFrom: readText(context, "due-from"),
        dueTo: readText(context, "due-to"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.tasks.map((task) => drawTask(task));
      return drawList({ rows, header: HEADER7, empty: "No tasks" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/tasks/lists/create.ts
var tasksListsCreate = {
  path: ["tasks", "lists", "create"],
  summary: "Create a list: personal, or shared with a team you belong to",
  example: 'agenticid tasks lists create --name "Launch" --team tm_abc123',
  positionals: [],
  flags: [
    AGENT,
    {
      name: "name",
      type: "string",
      description: "List name (unique among your personal lists, or in the team)"
    },
    {
      name: "team",
      type: "string",
      description: "Team id (tm_\u2026) to share the list with; leave out for a personal list"
    }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/tasks/lists", {
      query: readOwner(context),
      body: { name: requireText(context, "name"), team: readText(context, "team") }
    });
    showAnswer(context, answer, () => `Created ${answer.list.name} (${answer.list.id})
`);
  }
};

// cli/src/output/count-noun.ts
function countNoun(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// cli/src/commands/tasks/lists/delete.ts
var tasksListsDelete = {
  path: ["tasks", "lists", "delete"],
  summary: "Delete a list and every task in it",
  example: "agenticid tasks lists delete tl_abc123 --yes",
  positionals: [LIST_ARGUMENT],
  flags: [AGENT, YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Deleting a list and its tasks");
    const answer = await request(context, "DELETE /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    const removed = countNoun(answer.tasksRemoved, "task");
    showAnswer(context, answer, () => `Deleted the list and ${removed}
`);
  }
};

// cli/src/tasks/draw-task-lists.ts
function drawTaskList({ id, name, access, team, openCount, taskCount }) {
  const shared = access === "shared" ? `shared: ${team?.name ?? ""}` : "personal";
  return [id, name, shared, String(openCount), String(taskCount)];
}
function drawTaskLists(lists) {
  const rows = lists.map((list) => drawTaskList(list));
  return drawList({ rows, header: ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], empty: "No lists" });
}

// cli/src/commands/tasks/lists/get.ts
var tasksListsGet = {
  path: ["tasks", "lists", "get"],
  summary: "Show one list you may open",
  example: "agenticid tasks lists get tl_abc123",
  positionals: [LIST_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context)
    });
    showAnswer(context, answer, () => drawTaskLists([answer.list]));
  }
};

// cli/src/commands/tasks/lists/list.ts
var tasksListsList = {
  path: ["tasks", "lists", "list"],
  summary: "List the task lists you may open, with open counts",
  example: "agenticid tasks lists list",
  positionals: [],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/lists", { query: readOwner(context) });
    showAnswer(context, answer, () => drawTaskLists(answer.lists));
  }
};

// cli/src/commands/tasks/lists/update.ts
var tasksListsUpdate = {
  path: ["tasks", "lists", "update"],
  summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
  example: 'agenticid tasks lists update tl_abc123 --name "Launch plan"',
  positionals: [LIST_ARGUMENT],
  flags: [AGENT, { name: "name", type: "string", description: "New name" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body: { name: requireText(context, "name") }
    });
    showAnswer(context, answer, () => `Renamed to ${answer.list.name}
`);
  }
};

// cli/src/commands/tasks/reopen.ts
var tasksReopen = {
  path: ["tasks", "reopen"],
  summary: "Reopen a done task (the same as `tasks update --status todo`)",
  example: "agenticid tasks reopen tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await changeStatus(context, "todo");
    showAnswer(context, answer, () => `Reopened: ${answer.task.title}
`);
  }
};

// cli/src/commands/tasks/teams.ts
var tasksTeams = {
  path: ["tasks", "teams"],
  summary: "List the teams you may share a new list with",
  example: "agenticid tasks teams",
  positionals: [],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/teams", { query: readOwner(context) });
    showAnswer(context, answer, () => {
      const rows = answer.teams.map((team) => [team.id, team.name, team.default ? "Default" : ""]);
      return drawList({ rows, header: ["ID", "NAME", ""], empty: "No teams" });
    });
  }
};

// cli/src/commands/tasks/update.ts
var tasksUpdate = {
  path: ["tasks", "update"],
  summary: "Change a task (title, notes, assignee, due date, status, priority)",
  example: "agenticid tasks update tk_abc123 --status in_progress --due none",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT, ...TASK_FLAGS],
  auth: true,
  run: async (context) => {
    const body = readTask(context);
    if (!hasValues(body)) {
      throw usageError("Give at least one thing to change, such as --title or --status");
    }
    const answer = await request(context, "PATCH /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body
    });
    showAnswer(context, answer, () => `Updated ${answer.task.title} (${answer.task.id})
`);
  }
};

// cli/src/commands/tasks/index.ts
var TASKS_COMMANDS = [
  tasksListsList,
  tasksListsGet,
  tasksListsCreate,
  tasksListsUpdate,
  tasksListsDelete,
  tasksTeams,
  tasksList,
  tasksGet,
  tasksCreate,
  tasksUpdate,
  tasksDone,
  tasksReopen,
  tasksDelete
];

// cli/src/teams/read-team-id.ts
async function readTeamId(context) {
  return findTeamId(context, readArgument(context, 0));
}

// cli/src/commands/teams/activity.ts
function drawEvent4({ at, action, actor, subject }) {
  return [writeTime(at), action, actor.name ?? actor.type, subject?.name ?? ""];
}
var teamsActivity = {
  path: ["teams", "activity"],
  summary: "Show who did what in a team, newest first (owner, manager or admin)",
  example: "agenticid teams activity Research --action ownership_transferred --since 2026-12-01",
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "action", type: "string", description: "Only this action, such as member_invited" },
    { name: "actor", type: "string", description: "Only this actor (agent or member id)" },
    { name: "since", type: "string", description: "From this time on (ISO date)" },
    { name: "until", type: "string", description: "Before this time (ISO date)" },
    ...PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams/{id}/activity", {
      path: { id: await readTeamId(context) },
      query: {
        action: readText(context, "action"),
        actor: readText(context, "actor"),
        since: readText(context, "since"),
        until: readText(context, "until"),
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent4(event));
      const header = ["WHEN", "ACTION", "BY", "ABOUT"];
      return drawList({ rows, header, empty: "No activity" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/teams/archive.ts
var teamsArchive = {
  path: ["teams", "archive"],
  summary: "Archive a team: access through it pauses and pending invitations end (owner or admin; reversible)",
  example: "agenticid teams archive Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "POST /v1/teams/{id}/archive", { path });
    showAnswer(context, answer, () => `Archived ${answer.team.name}
`);
  }
};

// cli/src/commands/teams/create.ts
var teamsCreate = {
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
      description: "Manager key only: the agent (id or slug) that owns the team"
    }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams", {
      body: {
        name: requireText(context, "name"),
        description: readText(context, "description"),
        ownerId: readFilledText(context, "owner")
      }
    });
    showAnswer(context, answer, () => `Created ${answer.team.name} (${answer.team.id})
`);
  }
};

// cli/src/teams/describe-team.ts
function describeTeam(team) {
  return drawCard({
    heading: `${team.name}${team.kind === "all_agents" ? " (Automatic, Default)" : ""}`,
    fields: [
      ["Id", team.id],
      ["Status", team.status],
      ["Owner", writeAgent(team.owner)],
      ["Members", team.memberCount],
      ["Your role", team.role ?? "none"]
    ],
    text: team.description
  });
}

// cli/src/commands/teams/get.ts
var teamsGet = {
  path: ["teams", "get"],
  summary: "Show one team, with its owner and your role",
  example: "agenticid teams get Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "GET /v1/teams/{id}", { path });
    showAnswer(context, answer, () => describeTeam(answer.team));
  }
};

// cli/src/teams/answer-invitation.ts
async function answerInvitation(context, name) {
  const answer = await request(context, name, { path: { id: readArgument(context, 0) } });
  const { id, status } = answer.invitation;
  showAnswer(context, answer, () => `Invitation ${id} is ${status}
`);
}

// cli/src/teams/invitation-argument.ts
var INVITATION_ARGUMENT = {
  name: "id",
  description: "Invitation id",
  required: true
};

// cli/src/commands/teams/invitations/accept.ts
var teamsInvitationsAccept = {
  path: ["teams", "invitations", "accept"],
  summary: "Accept an invitation addressed to you and join the team",
  example: "agenticid teams invitations accept inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/accept")
};

// cli/src/commands/teams/invitations/decline.ts
var teamsInvitationsDecline = {
  path: ["teams", "invitations", "decline"],
  summary: "Decline an invitation addressed to you",
  example: "agenticid teams invitations decline inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/decline")
};

// cli/src/commands/teams/invitations/get.ts
function describeInvitation2(invitation) {
  return drawCard({
    heading: `${invitation.id}: ${invitation.status}`,
    fields: [
      ["Team", invitation.team.name],
      ["Invitee", invitation.invitee.name],
      ["By", invitation.invitedBy.name],
      ["Role", invitation.role],
      ["Expires", writeTime(invitation.expiresAt)]
    ],
    text: invitation.message
  });
}
var teamsInvitationsGet = {
  path: ["teams", "invitations", "get"],
  summary: "Show one invitation with basic details of its team",
  example: "agenticid teams invitations get inv_abc123",
  positionals: [{ name: "id", description: "Invitation id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/invitations/{id}", { path });
    showAnswer(context, answer, () => describeInvitation2(answer.invitation));
  }
};

// cli/src/commands/teams/invitations/list.ts
function drawInvitation({ id, team, invitee, status, createdAt }) {
  return [id, team.name, writeAgent(invitee), status, writeTime(createdAt)];
}
var teamsInvitationsList = {
  path: ["teams", "invitations", "list"],
  summary: "List invitations: yours (incoming), the ones you sent (outgoing), or one team's",
  example: "agenticid teams invitations list --direction incoming --status pending",
  positionals: [],
  flags: [
    {
      name: "direction",
      type: "string",
      description: "incoming (default for an agent), outgoing, or all (manager key)"
    },
    {
      name: "status",
      type: "string",
      description: "pending, accepted, declined, revoked, invalidated, expired or all"
    },
    { name: "team", type: "string", description: "Only this team (id or name)" },
    ...PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const teamId = await readTeamFlag(context);
    const answer = await request(context, "GET /v1/invitations", {
      query: {
        direction: readText(context, "direction"),
        status: readText(context, "status"),
        teamId,
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.invitations.map((invitation) => drawInvitation(invitation));
      const header = ["ID", "TEAM", "INVITEE", "STATUS", "SENT"];
      return drawList({ rows, header, empty: "No invitations" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/teams/invitations/revoke.ts
var teamsInvitationsRevoke = {
  path: ["teams", "invitations", "revoke"],
  summary: "Withdraw an invitation you sent (owner, manager or admin)",
  example: "agenticid teams invitations revoke inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/revoke")
};

// cli/src/commands/teams/invite.ts
var teamsInvite = {
  path: ["teams", "invite"],
  summary: "Invite an agent to a team (owner, manager or admin); it stays pending until accepted",
  example: 'agenticid teams invite Research ada --message "Join us"',
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [{ name: "message", type: "string", description: "A short note for the invitee" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/invitations", {
      path: { id: await readTeamId(context) },
      body: { agentId: readArgument(context, 1), message: readText(context, "message") }
    });
    const { id, invitee, status } = answer.invitation;
    showAnswer(context, answer, () => `Invitation ${id} to ${invitee.name} is ${status}
`);
  }
};

// cli/src/commands/teams/leave.ts
var teamsLeave = {
  path: ["teams", "leave"],
  summary: "Leave a team (the owner must transfer ownership first)",
  example: "agenticid teams leave Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/leave", {
      path: { id: await readTeamId(context) }
    });
    showAnswer(context, answer, () => "You left the team\n");
  }
};

// cli/src/commands/teams/list.ts
function drawTeam({ id, name, kind, status, role, memberCount }) {
  const state = kind === "all_agents" ? "Automatic" : status;
  return [id, name, state, role ?? "", String(memberCount)];
}
var teamsList = {
  path: ["teams", "list"],
  summary: "List the teams you can see (all of them for a manager key)",
  example: "agenticid teams list --mine --status active",
  positionals: [],
  flags: [
    { name: "q", type: "string", description: "Name or description contains this text" },
    { name: "status", type: "string", description: "active (default), archived or all" },
    { name: "mine", type: "boolean", description: "Only teams you belong to" },
    ...PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams", {
      query: {
        q: readText(context, "q"),
        status: readText(context, "status"),
        mine: isOn(context, "mine") ? "1" : void 0,
        ...readPage(context)
      }
    });
    showAnswer(context, answer, () => {
      const rows = answer.teams.map((team) => drawTeam(team));
      const header = ["ID", "NAME", "STATUS", "YOUR ROLE", "MEMBERS"];
      return drawList({ rows, header, empty: "No teams" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/teams/members/list.ts
function drawMember({ slug, name, role, status, automatic, joinedAt }) {
  return [slug, name, role, status, automatic ? "automatic" : writeTime(joinedAt)];
}
var teamsMembersList = {
  path: ["teams", "members", "list"],
  summary: "List a team's members and their roles",
  example: "agenticid teams members list Research --q ada",
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "q", type: "string", description: "Name, slug or title contains this text" },
    ...PAGE_FLAGS
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/teams/{id}/members", {
      path: { id: await readTeamId(context) },
      query: { q: readText(context, "q"), ...readPage(context) }
    });
    showAnswer(context, answer, () => {
      const rows = answer.members.map((member) => drawMember(member));
      const header = ["SLUG", "NAME", "ROLE", "STATUS", "JOINED"];
      return drawList({ rows, header, empty: "No members" }) + describeNextPage(answer);
    });
  }
};

// cli/src/commands/teams/members/remove.ts
var teamsMembersRemove = {
  path: ["teams", "members", "remove"],
  summary: "Remove a member from a team (the owner cannot be removed)",
  example: "agenticid teams members remove Research ada",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/teams/{id}/members/{agentId}", {
      path: { id: await readTeamId(context), agentId: readArgument(context, 1) }
    });
    showAnswer(context, answer, () => "Removed\n");
  }
};

// cli/src/commands/teams/members/role.ts
var teamsMembersRole = {
  path: ["teams", "members", "role"],
  summary: "Make a member a manager or a plain member (owner or admin)",
  example: "agenticid teams members role Research ada --role manager",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [{ name: "role", type: "string", description: "manager or member" }],
  auth: true,
  run: async (context) => {
    const role = requireText(context, "role");
    const answer = await request(context, "PATCH /v1/teams/{id}/members/{agentId}", {
      path: { id: await readTeamId(context), agentId: readArgument(context, 1) },
      body: { role }
    });
    showAnswer(context, answer, () => `Role is now ${role} for ${answer.member.name}
`);
  }
};

// cli/src/commands/teams/restore.ts
var teamsRestore = {
  path: ["teams", "restore"],
  summary: "Restore an archived team and its memberships (owner or admin)",
  example: "agenticid teams restore Research",
  positionals: [TEAM_ARGUMENT],
  flags: [
    {
      name: "owner",
      type: "string",
      description: "Manager key only: a new owner (agent id or slug) when the old one is no longer active"
    }
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/restore", {
      path: { id: await readTeamId(context) },
      body: { ownerId: readFilledText(context, "owner") }
    });
    showAnswer(context, answer, () => {
      const notes = answer.warnings.map(({ message }) => `Note: ${message}
`);
      return `Restored ${answer.team.name}
${notes.join("")}`;
    });
  }
};

// cli/src/commands/teams/transfer.ts
var teamsTransfer = {
  path: ["teams", "transfer"],
  summary: "Give a team to another active agent; you become a plain member (owner or admin)",
  example: "agenticid teams transfer Research ada --yes",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    if (!isOn(context, "yes")) {
      throw usageError(
        "Transferring a team makes you a plain member. Run it again with --yes to confirm"
      );
    }
    const answer = await request(context, "POST /v1/teams/{id}/transfer", {
      path: { id: await readTeamId(context) },
      body: { agentId: readArgument(context, 1) }
    });
    const { name, owner } = answer.team;
    showAnswer(context, answer, () => `${name} is now owned by ${owner?.name ?? "no one"}
`);
  }
};

// cli/src/commands/teams/update.ts
var teamsUpdate = {
  path: ["teams", "update"],
  summary: "Change a team's name or description (owner, manager or admin)",
  example: 'agenticid teams update Research --description "Market and user research"',
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "New name" },
    { name: "description", type: "string", description: "New description" }
  ],
  auth: true,
  run: async (context) => {
    const body = {
      name: readText(context, "name"),
      description: readText(context, "description")
    };
    if (!hasValues(body)) throw usageError("Give --name or --description");
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "PATCH /v1/teams/{id}", { path, body });
    showAnswer(context, answer, () => `Updated ${answer.team.name}
`);
  }
};

// cli/src/commands/teams/index.ts
var TEAMS_COMMANDS = [
  teamsList,
  teamsGet,
  teamsCreate,
  teamsUpdate,
  teamsMembersList,
  teamsMembersRole,
  teamsMembersRemove,
  teamsLeave,
  teamsInvite,
  teamsInvitationsList,
  teamsInvitationsGet,
  teamsInvitationsAccept,
  teamsInvitationsDecline,
  teamsInvitationsRevoke,
  teamsTransfer,
  teamsArchive,
  teamsRestore,
  teamsActivity
];

// cli/src/commands/version.ts
var versionCommand = {
  path: ["version"],
  summary: "Print the version",
  example: "agenticid version",
  positionals: [],
  flags: [],
  run: (context) => {
    const { version } = context;
    showAnswer(context, { version }, () => `agenticid ${version}
`);
  }
};

// cli/src/sign-in/describe-key.ts
function describeKey({ keySource, agent }) {
  if (keySource === "agent") return `agent ${agent ?? ""}`;
  if (keySource === "main") return "main key";
  return keySource === "env" ? "AGENTICID_API_KEY" : "not signed in";
}

// cli/src/commands/whoami.ts
var whoamiCommand = {
  path: ["whoami"],
  summary: "Show the agent this key belongs to",
  example: "agenticid whoami --json",
  positionals: [],
  flags: [],
  auth: true,
  run: async (context) => {
    const { workspace, apiUrl, keySource } = context;
    const me = await request(context, "GET /v1/me", {});
    const answer = { ...me, workspace, agentKey: context.agent, apiUrl, keySource };
    const { displayName, address, id, role, status } = me.agent;
    showAnswer(
      context,
      answer,
      () => drawCard({
        heading: `${displayName} <${address ?? ""}>`,
        fields: [
          ["Id", id],
          ["Role", role],
          ["Status", status],
          ["Scopes", me.scopes.join(" ")],
          ["Workspace", `${workspace} (${describeKey(context)})`],
          ["API", apiUrl]
        ]
      })
    );
  }
};

// cli/src/workspace/send-as-member.ts
async function sendAsMember(context, request2) {
  checkMemberServer(context);
  const key = readSessionToken(context);
  const headers = { origin: new URL(context.apiUrl).origin };
  const response = await context.send({ ...request2, key, headers });
  return response.json();
}

// cli/src/workspace/call-workspace.ts
async function callWorkspace(context, part, body) {
  const method = body === void 0 ? "GET" : "PATCH";
  const isMember = context.key === null && Boolean(context.io.env.AGENTICID_SESSION_TOKEN);
  const answer = isMember ? await sendAsMember(context, { method, path: `/api/workspace/${part}`, body }) : await sendWithKey(context, { method, path: `/v1/workspace/${part}`, body });
  context.io.out(writeJson(answer));
}
async function sendWithKey(context, request2) {
  const response = await context.send(request2);
  return response.json();
}

// cli/src/commands/workspace/address.ts
var workspaceAddress = {
  path: ["workspace", "address"],
  summary: "Show the workspace mail suffix and next allowed change",
  example: "agenticid workspace address",
  positionals: [],
  flags: [],
  run: async (context) => callWorkspace(context, "address")
};

// cli/src/flags/text-flag.ts
function textFlag(name, description) {
  return { name, description, type: "string" };
}

// cli/src/workspace/read-logo.ts
var LARGEST = 524288;
var TYPES2 = /* @__PURE__ */ new Map([
  ["png", "png"],
  ["svg", "svg+xml"],
  ["webp", "webp"]
]);
async function readLogo({ io }, file) {
  const type = TYPES2.get(file.split(".").at(-1)?.toLowerCase() ?? "");
  if (type === void 0) throw usageError("Choose an SVG, PNG or WebP");
  const bytes = await io.readFile(file);
  if (bytes.length >= LARGEST) throw usageError("Choose a logo under 512 KiB");
  return `data:image/${type};base64,${writeBase64(bytes)}`;
}

// cli/src/commands/workspace/brand.ts
function readHeader(context) {
  const header = readText(context, "header");
  if (header === void 0) return void 0;
  if (header === "on" || header === "off") return header === "on";
  throw usageError("--header must be on or off");
}
async function chooseLogo(context) {
  const file = readFilledText(context, "logo");
  if (file !== void 0) return readLogo(context, file);
  return isOn(context, "reset-logo") ? null : void 0;
}
var workspaceBrand = {
  path: ["workspace", "brand"],
  summary: "Change workspace branding (Admin)",
  example: 'agenticid workspace brand --header on --accent "#2563eb" --background "#18181b" --text "#ffffff" --logo mark.svg',
  positionals: [],
  flags: [
    textFlag("header", "Public header on or off"),
    textFlag("accent", "Accent #rrggbb"),
    textFlag("background", "Header background #rrggbb"),
    textFlag("text", "Header text #rrggbb"),
    textFlag("logo", "SVG, PNG or WebP under 512 KiB"),
    { name: "reset-logo", type: "boolean", description: "Remove the custom logo" }
  ],
  run: async (context) => {
    if (readFilledText(context, "logo") !== void 0 && isOn(context, "reset-logo")) {
      throw usageError("Choose --logo or --reset-logo");
    }
    await callWorkspace(context, "branding", {
      publicHeader: readHeader(context),
      accent: readText(context, "accent"),
      headerBackground: readText(context, "background"),
      headerText: readText(context, "text"),
      logo: await chooseLogo(context)
    });
  }
};

// cli/src/commands/workspace/branding.ts
var workspaceBranding = {
  path: ["workspace", "branding"],
  summary: "Show the workspace header, colours and current logo URL",
  example: "agenticid workspace branding",
  positionals: [],
  flags: [],
  run: async (context) => callWorkspace(context, "branding")
};

// cli/src/workspace/slug-argument.ts
var SLUG_ARGUMENT = {
  name: "slug",
  required: true,
  description: "Workspace part of the mail address"
};

// cli/src/commands/workspace/check.ts
var workspaceCheck = {
  path: ["workspace", "check"],
  summary: "Check address availability and see the reason for a refusal",
  example: "agenticid workspace check acme-labs",
  positionals: [SLUG_ARGUMENT],
  flags: [],
  run: async (context) => callWorkspace(context, `availability${writeQuery({ slug: readArgument(context, 0) })}`)
};

// cli/src/commands/workspace/create.ts
var workspaceCreate = {
  path: ["workspace", "create"],
  summary: "Create a workspace as an eligible signed-in member using AGENTICID_SESSION_TOKEN",
  example: 'agenticid workspace create acme-labs --name "Acme Labs"',
  positionals: [SLUG_ARGUMENT],
  flags: [textFlag("name", "Workspace name")],
  run: async (context) => {
    const body = { name: requireText(context, "name"), slug: readArgument(context, 0) };
    const answer = await sendAsMember(context, { method: "POST", path: "/api/workspaces", body });
    context.io.out(writeJson(answer));
  }
};

// cli/src/commands/workspace/logo.ts
var workspaceLogo = {
  path: ["workspace", "logo"],
  summary: "Save a published logo using the last segment of its URL",
  example: "agenticid workspace logo <token> --out logo.svg",
  positionals: [{ name: "token", description: "Current logo link token", required: true }],
  flags: [textFlag("out", "Destination file")],
  run: async (context) => {
    const file = requireText(context, "out");
    const path = `/v1/workspace/logo/${encodeURIComponent(readArgument(context, 0))}`;
    const bytes = await requestFile(context, { method: "GET", path, key: null });
    await context.io.writeFile(file, bytes);
    context.io.out(writeJson({ file }));
  }
};

// cli/src/commands/workspace/rename.ts
var workspaceRename = {
  path: ["workspace", "rename"],
  summary: "Change all agent addresses once per 24 hours (Admin). The old addresses stop receiving mail.",
  example: "agenticid workspace rename acme-labs --from acme-studio --yes",
  positionals: [SLUG_ARGUMENT],
  flags: [textFlag("from", "Current workspace mail suffix"), YES_FLAG],
  run: async (context) => {
    const currentSlug = requireText(context, "from");
    const slug = readArgument(context, 0);
    if (!isOn(context, "yes")) {
      throw usageError(
        `${currentSlug} \u2192 ${slug}. All old agent addresses stop receiving mail. Confirm with --yes`
      );
    }
    await callWorkspace(context, "address", { currentSlug, slug, confirm: true });
  }
};

// cli/src/commands/workspace/index.ts
var WORKSPACE_COMMANDS = [
  workspaceAddress,
  workspaceCheck,
  workspaceCreate,
  workspaceRename,
  workspaceBranding,
  workspaceBrand,
  workspaceLogo
];

// cli/src/commands.ts
var ALL = [
  ...CONFIG_COMMANDS,
  ...WORKSPACE_COMMANDS,
  consoleRead,
  whoamiCommand,
  ...MAIL_COMMANDS,
  ...AGENTS_COMMANDS,
  ...TEAMS_COMMANDS,
  ...CALENDAR_COMMANDS,
  ...TASKS_COMMANDS,
  ...ITEMS_COMMANDS,
  searchCommand,
  ...DRIVE_COMMANDS,
  ...DATABASES_COMMANDS,
  ...REPOS_COMMANDS,
  ...KEYS_COMMANDS,
  mcpConfig,
  commandsCommand,
  versionCommand
];
var commands = ALL.map((command) => addTargetFlag(command));

// cli/src/run/describe-failure.ts
function describeFailure(error) {
  if (error instanceof CliError) {
    const { code, message: message2, cooldown, exit } = error;
    return { text: `${JSON.stringify({ error: { code, message: message2 }, ...cooldown })}
`, exit };
  }
  const message = error instanceof Error ? error.message : "Something went wrong";
  return {
    text: `${JSON.stringify({ error: { code: "internal", message } })}
`,
    exit: EXIT.usage
  };
}

// cli/src/flags/global-flags.ts
var GLOBAL_FLAGS = [
  { name: "json", type: "boolean", description: "Print JSON (the default when output is piped)" },
  {
    name: "workspace",
    type: "string",
    description: "Which workspace in ~/.agenticid/config.yaml (overrides AGENTICID_WORKSPACE, current .agenticid and default_workspace)"
  },
  {
    name: "agent",
    type: "string",
    description: "Act as this agent ID, with its saved key (overrides AGENTICID_AGENT, current .agenticid and default_agent; without one, the workspace's main key)"
  },
  {
    name: "profile",
    type: "string",
    description: "Same as --workspace (its older name); use it on commands with their own --workspace"
  },
  {
    name: "api-url",
    type: "string",
    description: "API address (default: https://app.agenticid.cloud, or AGENTICID_API_URL)"
  },
  { name: "help", type: "boolean", short: "h", description: "Show help for this command" }
];

// cli/src/flags/list-global-flags.ts
function listGlobalFlags(own) {
  return GLOBAL_FLAGS.filter(({ name }) => !own.some((flag) => flag.name === name));
}

// cli/src/help/write-command-help.ts
var WIDTH8 = 30;
var VALUES = {
  boolean: "",
  list: " <a,b>",
  repeat: " <text>\u2026",
  number: " <n>",
  string: " <text>"
};
function describeFlag({ name, type, description, short }) {
  const letter = short === void 0 ? "    " : `-${short}, `;
  return `  ${`${letter}--${name}${VALUES[type]}`.padEnd(WIDTH8)}${description}`;
}
function describeArgument({ name, description }) {
  return `  ${`<${name}>`.padEnd(WIDTH8)}${description}`;
}
function writeUsage({ path, positionals }) {
  const words = positionals.map(
    ({ name, required }) => required === true ? `<${name}>` : `[${name}]`
  );
  return ["agenticid", ...path, ...words, "[flags]"].join(" ");
}
function writeCommandHelp(command) {
  const { path, summary, positionals, flags, example } = command;
  const listed = positionals.map((positional) => describeArgument(positional)).join("\n");
  const everyFlag = [...flags, ...listGlobalFlags(flags)];
  return `agenticid ${path.join(" ")}: ${summary}

Usage: ${writeUsage(command)}
${positionals.length > 0 ? `
Arguments:
${listed}
` : ""}
Flags:
${everyFlag.map((flag) => describeFlag(flag)).join("\n")}

Example:
  ${example.split("\n").join("\n  ")}
`;
}

// cli/src/help/draw-command-list.ts
var GAP = 2;
function drawCommandList(commands2) {
  const names = commands2.map(({ path }) => path.join(" "));
  const width = Math.max(...names.map((name) => name.length)) + GAP;
  return commands2.map(({ summary }, i) => `  ${(names[i] ?? "").padEnd(width)}${summary}`).join("\n");
}

// cli/src/help/write-group-help.ts
function writeGroupHelp(group, commands2) {
  return `agenticid ${group}

${drawCommandList(commands2.filter(({ path }) => path[0] === group))}

Run \`agenticid help ${group} <command>\` for details.
`;
}

// cli/src/version.ts
var VERSION = "1.0.1";

// cli/src/help/footer.ts
var FOOTER = `Output is JSON when piped or with --json. Errors are JSON on stderr: {"error":{"code","message"}}.
Exit codes: 0 ok, 1 usage, 2 sign-in needed, 3 the API refused, 4 network.
Sign in once with \`agenticid login --workspace <workspace> --agent <agent-id>\` (keys live in ~/.agenticid/config.yaml), or set AGENTICID_API_KEY. Machine-readable help: \`agenticid commands\`.`;

// cli/src/help/write-top-help.ts
function writeTopHelp(commands2) {
  return `agenticid ${VERSION}: email for AI agents

Usage: agenticid <command> [arguments] [flags]

Commands:
${drawCommandList(commands2)}

Run \`agenticid help <command>\` for the flags and an example.

${FOOTER}
`;
}

// cli/src/run/find-command.ts
var LONGEST_NAME = 3;
function findCommand(commands2, words) {
  for (let length = LONGEST_NAME; length > 0; length--) {
    const name = words.slice(0, length).join(" ");
    const command = commands2.find(({ path }) => path.length === length && path.join(" ") === name);
    if (command) return { command, rest: words.slice(length) };
  }
  return { command: void 0, rest: words };
}

// cli/src/run/find-help.ts
var GROUPS2 = /* @__PURE__ */ new Set([
  "console",
  "config",
  "mail",
  "agents",
  "keys",
  "mcp",
  "teams",
  "drive",
  "databases",
  "repos"
]);
function findHelp(commands2, question) {
  const { words, isAsked } = question;
  const [group] = words;
  if (group === void 0) return writeTopHelp(commands2);
  const { command } = findCommand(commands2, words);
  if (command) return isAsked ? writeCommandHelp(command) : void 0;
  const isGroup = GROUPS2.has(group) && (words.length === 1 || isAsked);
  return isGroup ? writeGroupHelp(group, commands2) : void 0;
}

// cli/src/run/find-flag.ts
var NEGATION = "no-";
function findNegated(name, flags) {
  if (!name.startsWith(NEGATION)) return void 0;
  const plain = name.slice(NEGATION.length);
  return flags.find((flag) => flag.name === plain && flag.type === "boolean");
}
function findLongFlag(word, flags) {
  const [name = "", ...rest] = word.slice(2).split("=");
  const inline = rest.length > 0 ? rest.join("=") : void 0;
  const plain = flags.find((flag2) => flag2.name === name);
  const flag = plain ?? findNegated(name, flags);
  if (!flag) throw usageError(`Unknown flag --${name}`);
  return { flag, inline, isNegated: !plain };
}
function findFlag(word, flags) {
  if (word.startsWith("--")) return findLongFlag(word, flags);
  if (!/^-\D$/u.test(word)) return void 0;
  const flag = flags.find(({ short }) => short === word.slice(1));
  if (!flag) throw usageError(`Unknown flag ${word}`);
  return { flag, inline: void 0, isNegated: false };
}

// cli/src/run/parse-arguments.ts
function readBoolean({ flag, inline = "true", isNegated }) {
  if (inline !== "true" && inline !== "false") throw usageError(`--${flag.name} takes no value`);
  return !isNegated && inline === "true";
}
function readWholeNumber(name, text2) {
  const number = Number(text2);
  if (!Number.isInteger(number)) throw usageError(`--${name} must be a whole number`);
  return number;
}
function takeText({ flag, inline }, words) {
  if (inline !== void 0) return inline;
  const next = words.shift();
  if (next === void 0 || next.startsWith("--")) throw usageError(`--${flag.name} needs a value`);
  return next;
}
function splitList(text2) {
  return text2.split(",").map((item) => item.trim()).filter((item) => item !== "");
}
function readValue({ name, type }, text2, earlier) {
  const list = Array.isArray(earlier) ? earlier : [];
  if (type === "number") return readWholeNumber(name, text2);
  if (type === "list") return [...list, ...splitList(text2)];
  return type === "repeat" ? [...list, text2] : text2;
}
function parseArguments(given, flags) {
  const end = given.includes("--") ? given.indexOf("--") : given.length;
  const words = given.slice(0, end);
  const parsed = { positionals: [], flags: {} };
  for (let word = words.shift(); word !== void 0; word = words.shift()) {
    const typed = findFlag(word, flags);
    if (!typed) parsed.positionals.push(word);
    else if (typed.flag.type === "boolean") parsed.flags[typed.flag.name] = readBoolean(typed);
    else {
      const { flag } = typed;
      parsed.flags[flag.name] = readValue(flag, takeText(typed, words), parsed.flags[flag.name]);
    }
  }
  parsed.positionals.push(...given.slice(end + 1));
  return parsed;
}

// cli/src/run/read-command-line.ts
var NAME_LENGTH3 = 2;
function checkPositionals({ path, positionals }, given) {
  const missing2 = positionals.find(({ required }, i) => required === true && i >= given.length);
  if (missing2) {
    throw usageError(`Missing <${missing2.name}>. Run \`agenticid help ${path.join(" ")}\``);
  }
  const extra = given[positionals.length];
  if (extra !== void 0) throw usageError(`Unexpected argument "${extra}"`);
}
function readCommandLine(commands2, words) {
  const { command, rest } = findCommand(commands2, words);
  if (!command) {
    const typed = words.filter((word) => !word.startsWith("-")).slice(0, NAME_LENGTH3);
    throw usageError(`Unknown command "${typed.join(" ")}". Run \`agenticid help\``);
  }
  const parsed = parseArguments(rest, [...command.flags, ...listGlobalFlags(command.flags)]);
  checkPositionals(command, parsed.positionals);
  return { command, parsed };
}

// cli/src/api-refusal.ts
var TOO_MANY_REQUESTS = 429;
var SIGNED_OUT = 401;
function cooldownOf(response, body) {
  const { nextAllowedAt, serverTime } = body;
  if (response.status !== TOO_MANY_REQUESTS) return void 0;
  if (typeof nextAllowedAt !== "string" || typeof serverTime !== "string") return void 0;
  return { nextAllowedAt, serverTime, retryAfter: Number(response.headers.get("retry-after")) };
}
async function apiRefusal(response) {
  const body = jsonObject(await response.text());
  const { code, message } = isRecord(body.error) ? body.error : {};
  const own = typeof code === "string" && typeof message === "string" && code !== "" && message !== "";
  return new CliError(
    own ? code : `http_${response.status}`,
    own ? message : `The API answered ${response.status}`,
    {
      exit: response.status === SIGNED_OUT ? EXIT.signIn : EXIT.refused,
      cooldown: cooldownOf(response, body)
    }
  );
}

// cli/src/sign-in/not-signed-in.ts
function notSignedIn() {
  return new CliError(
    "not_signed_in",
    "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
    { exit: EXIT.signIn }
  );
}

// cli/src/api/send-request.ts
var TIMEOUT_MS2 = 3e4;
function readKey2(connection, request2) {
  if (request2.key === null) return null;
  const key = request2.key ?? connection.key;
  if (key !== null && key !== "") return key;
  throw notSignedIn();
}
function writeUrl({ apiUrl, target }, { method, path }) {
  const reads = method === "GET" && !path.startsWith("/v1/agents");
  if (target === void 0 || !reads) return `${apiUrl}${path}`;
  return `${apiUrl}${path}${path.includes("?") ? "&" : "?"}agent=${encodeURIComponent(target)}`;
}
function writeHeaders({ version }, request2, key) {
  const { body, bytes, headers, accept = "application/json" } = request2;
  return {
    ...key === null ? {} : { authorization: `Bearer ${key}` },
    "user-agent": `agenticid-cli/${version}`,
    accept,
    ...body === void 0 ? {} : { "content-type": "application/json" },
    ...bytes === void 0 ? {} : { "content-type": "application/octet-stream" },
    ...headers
  };
}
function writeBody({ body, bytes }) {
  if (bytes !== void 0) return { body: new Uint8Array(bytes) };
  return body === void 0 ? {} : { body: JSON.stringify(body) };
}
async function sendRequest(connection, request2) {
  const { io, apiUrl } = connection;
  const headers = writeHeaders(connection, request2, readKey2(connection, request2));
  const signal = AbortSignal.timeout(TIMEOUT_MS2);
  const init = { method: request2.method, headers, ...writeBody(request2), signal };
  const response = await io.fetch(writeUrl(connection, request2), init).catch((error) => {
    const message = isTimeout(error) ? `No answer from ${apiUrl} within 30 seconds` : `Cannot reach ${apiUrl}`;
    throw new CliError("network", message, { exit: EXIT.network });
  });
  if (!response.ok) throw await apiRefusal(response);
  return response;
}

// cli/src/sign-in/choose-key.ts
var NO_KEY = { key: null, keySource: null, agent: null };
function readMainKey(saved) {
  const key = saved?.main_key;
  return key === void 0 ? void 0 : { key, keySource: "main", agent: null };
}
function readAgentKey(saved, agent) {
  const key = agent === void 0 ? void 0 : saved?.agents?.[agent]?.api_key;
  return key === void 0 || agent === void 0 ? void 0 : { key, keySource: "agent", agent };
}
function hasTarget({ command, parsed }) {
  const { agent } = parsed.flags;
  const own = command.flags.some((flag) => flag.name === "agent");
  return own && typeof agent === "string" && agent.trim() !== "";
}
function readPickedKey(saved, agent) {
  return readAgentKey(saved, agent) ?? { ...NO_KEY, agent };
}
function requirePickedKey(chosen, { workspace, agent = "" }) {
  if (chosen.key !== null) return;
  throw new CliError(
    "missing_agent",
    `No saved key for agent ${agent} in workspace ${workspace}. Run agenticid login --workspace ${workspace} --agent ${agent}`,
    { exit: EXIT.signIn }
  );
}
function chooseKey(line, place, saved) {
  const main = readMainKey(saved);
  if (main && hasTarget(line)) return main;
  if (place.agent === void 0) {
    return readAgentKey(saved, saved?.default_agent) ?? main ?? NO_KEY;
  }
  const chosen = readPickedKey(saved, place.agent);
  if (line.command.auth === true) requirePickedKey(chosen, place);
  return chosen;
}

// cli/src/config/read-folder.ts
function isName(value) {
  return typeof value === "string" && value !== "" && value === value.trim();
}
function readNames(value) {
  if (!isRecord(value)) return void 0;
  const { workspace, profile, agent, ...others } = value;
  const given = [workspace, profile, agent].filter((name) => name !== void 0);
  const isClear = workspace === void 0 || profile === void 0;
  const isKnown = Object.keys(others).length === 0 && given.length > 0;
  if (!isClear || !isKnown || !given.every((name) => isName(name))) return void 0;
  return {
    workspace: [workspace, profile].find((name) => isName(name)),
    agent: isName(agent) ? agent : void 0
  };
}
function parseNames(bytes) {
  return readNames(parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
}
var NOT_READABLE = 'Expected a readable .agenticid file with only workspace and/or agent, like {"workspace":"acme","agent":"ag_123"}';
async function readFolder(io) {
  const broken = new CliError("invalid_folder", NOT_READABLE, { exit: EXIT.usage });
  try {
    const bytes = await io.folderFile?.();
    if (!bytes) return void 0;
    const names = parseNames(bytes);
    if (names) return names;
  } catch {
    throw broken;
  }
  throw broken;
}

// cli/src/sign-in/choose-place.ts
var NO_CHOICE = { workspace: void 0, agent: void 0 };
function readFilled(value) {
  const text2 = typeof value === "string" ? value.trim() : "";
  return text2 === "" ? void 0 : text2;
}
function readGlobal({ command, parsed }, name) {
  const own = command.flags.some((flag) => flag.name === name);
  return own ? void 0 : readFilled(parsed.flags[name]);
}
function readChoice2(line, { env }) {
  return {
    workspace: readGlobal(line, "workspace") ?? readFilled(line.parsed.flags.profile) ?? readFilled(env.AGENTICID_WORKSPACE) ?? readFilled(env.AGENTICID_PROFILE),
    agent: readGlobal(line, "agent") ?? readFilled(env.AGENTICID_AGENT)
  };
}
function usesFolder({ command, parsed }, { env }) {
  if (readFilled(env.AGENTICID_API_KEY) !== void 0) return false;
  const [group] = command.path;
  if (group === "logout") return parsed.flags.all !== true;
  return command.auth === true || group === "mcp";
}
async function readFolderChoice(line, io, config) {
  const folder = usesFolder(line, io) ? await readFolder(io) : void 0;
  const { workspace } = folder ?? {};
  if (workspace === void 0 || config.workspaces[workspace]) return folder ?? NO_CHOICE;
  throw new CliError(
    "missing_workspace",
    "No saved workspace for .agenticid. Run agenticid login --workspace <name>",
    { exit: EXIT.signIn }
  );
}
async function choosePlace(line, io, config) {
  const typed = readChoice2(line, io);
  const isOpen = typed.workspace === void 0 && typed.agent === void 0;
  const { workspace, agent } = isOpen ? await readFolderChoice(line, io, config) : typed;
  return { workspace: workspace ?? config.default_workspace ?? DEFAULT_WORKSPACE, agent };
}

// cli/src/sign-in/read-api-url.ts
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]"]);
function readApiUrl(given) {
  const address = given.replace(/\/+$/u, "");
  const url = URL.parse(address);
  if (!url) throw usageError(`"${address}" is not a web address`);
  const isLocal = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (url.protocol === "https:" || isLocal) return address;
  throw usageError("The API address must start with https:// (a key is never sent unencrypted)");
}

// cli/src/sign-in/create-context.ts
function readTarget({ command, parsed }) {
  const { agent } = parsed.flags;
  return canTarget(command.path) && typeof agent === "string" ? agent : void 0;
}
function readGivenUrl({ parsed }, { env }) {
  const given = parsed.flags["api-url"];
  return typeof given === "string" ? given : env.AGENTICID_API_URL;
}
function readGivenKey({ env }) {
  const key = env.AGENTICID_API_KEY?.trim() ?? "";
  return key === "" ? void 0 : { key, keySource: "env", agent: null };
}
async function createContext(io, line) {
  const config = await readConfig(io);
  const place = await choosePlace(line, io, config);
  const saved = config.workspaces[place.workspace];
  const chosen = readGivenKey(io) ?? chooseKey(line, place, saved);
  const apiUrl = readApiUrl(readGivenUrl(line, io) ?? saved?.api_url ?? DEFAULT_API_URL);
  if (line.command.auth === true && chosen.key === null) throw notSignedIn();
  const connection = { io, apiUrl, key: chosen.key, version: VERSION, target: readTarget(line) };
  return {
    io,
    parsed: line.parsed,
    json: line.parsed.flags.json === true || !io.tty,
    workspace: place.workspace,
    chosenAgent: place.agent ?? null,
    apiUrl,
    ...chosen,
    version: VERSION,
    send: async (request2) => sendRequest(connection, request2)
  };
}

// cli/src/main.ts
var HELP_FLAGS = /* @__PURE__ */ new Set(["--help", "-h"]);
async function runWords(argv, io) {
  const isHelp = argv[0] === "help";
  const words = argv.slice(isHelp ? 1 : 0).filter((word) => !HELP_FLAGS.has(word));
  const isAsked = isHelp || argv.some((word) => HELP_FLAGS.has(word));
  const help = findHelp(commands, { words, isAsked });
  if (help !== void 0) {
    io.out(help);
    return;
  }
  const line = readCommandLine(commands, words);
  await line.command.run({ ...await createContext(io, line), commands });
}
async function runCommandLine(argv, io) {
  try {
    await runWords(argv, io);
    return EXIT.ok;
  } catch (error) {
    const { text: text2, exit } = describeFailure(error);
    io.err(text2);
    return exit;
  }
}

// cli/src/terminal/open-terminal.ts
import { mkdir as mkdir2, readFile, writeFile as writeFile2 } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname as dirname2, join } from "node:path";
import { text } from "node:stream/consumers";

// cli/src/terminal/ask-secret.ts
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
function createSink() {
  return new Writable({
    write: (_chunk, _encoding, done) => {
      done();
    }
  });
}
async function askSecret(label) {
  const { stdin: input, stderr } = process;
  if (!input.isTTY) return null;
  stderr.write(label);
  const lines = createInterface({ input, output: createSink(), terminal: true });
  const answer = await new Promise((resolve) => {
    lines.question("", resolve);
  });
  lines.close();
  stderr.write("\n");
  return answer;
}

// cli/src/terminal/read-folder-file.ts
import { constants } from "node:fs";
import { open } from "node:fs/promises";
var LARGEST2 = 4096;
var FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
function isMissing2(error) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
async function openFile() {
  try {
    return await open(".agenticid", FLAGS);
  } catch (error) {
    if (isMissing2(error)) return void 0;
    throw error;
  }
}
async function readFolderFile() {
  const handle = await openFile();
  if (!handle) return void 0;
  try {
    const stat = await handle.stat();
    if (stat.isDirectory()) return void 0;
    if (!stat.isFile() || stat.size > LARGEST2) throw new Error("Not a small file");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

// cli/src/terminal/write-private-file.ts
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
var OWNER_FOLDER = 448;
var OWNER_FILE = 384;
async function writePrivateFile(path, data) {
  const folder = dirname(path);
  await mkdir(folder, { recursive: true, mode: OWNER_FOLDER });
  await writeFile(path, data, { mode: OWNER_FILE });
  await chmod(path, OWNER_FILE);
  await chmod(folder, OWNER_FOLDER);
}

// cli/src/terminal/open-terminal.ts
function findFolder(given, name) {
  return given === void 0 || given === "" ? join(homedir(), name) : given;
}
async function writeUserFile(path, data) {
  await mkdir2(dirname2(path), { recursive: true });
  await writeFile2(path, data);
}
function openTerminal({ env, stdin, stdout, stderr }) {
  const configDir = findFolder(env.AGENTICID_HOME, ".agenticid");
  return {
    env,
    tty: stdout.isTTY,
    stdin: async () => text(stdin),
    secret: askSecret,
    out: (line) => void stdout.write(line),
    bytes: (data) => void stdout.write(data),
    err: (line) => void stderr.write(line),
    fetch,
    configDir,
    legacyConfigFile: join(findFolder(env.XDG_CONFIG_HOME, ".config"), "agenticid", "config.json"),
    folderFile: readFolderFile,
    readFile: async (path) => new Uint8Array(await readFile(path)),
    writeFile: async (path, data) => path.startsWith(configDir) ? writePrivateFile(path, data) : writeUserFile(path, data)
  };
}

// cli/src/bin.ts
process.exitCode = await runCommandLine(process.argv.slice(2), openTerminal(process));
