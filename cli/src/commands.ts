/** Every command of `agenticid`: its help text and what it does. `commands` prints this tree as JSON. */
import { readConfig, writeConfig } from "./config";
import { configCommands, sourceLabel } from "./config-commands";
import { databasesCommands } from "./databases-commands";
import { driveCommands } from "./drive-commands";
import {
  agentId,
  bool,
  confirmed,
  enc,
  list,
  need,
  num,
  pos,
  query,
  show,
  str,
  YES,
} from "./helpers";
import type { Json } from "./helpers";
import { itemCommands } from "./item-commands";
import { planningCommands } from "./planning-commands";
import { clip, people, person, pretty, table, when } from "./render";
import { reposCommands } from "./repos-commands";
import { searchCommands } from "./search-commands";
import {
  avatarFlags,
  avatarOptions,
  profileCommands,
  teamCommands,
  teamId,
} from "./teams-commands";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";
import { workspaceCommands } from "./workspace-commands";

const TYPES: Record<string, string> = {
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  html: "text/html",
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
};

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

async function bodyOf(c: Context) {
  const text = str(c, "text");
  const textFile = str(c, "text-file");
  if (text !== undefined && textFile !== undefined) {
    throw new CliError("usage", "Use --text or --text-file, not both", EXIT.usage);
  }
  let body: string | undefined;
  if (textFile !== undefined) {
    body =
      textFile === "-"
        ? await c.io.stdin()
        : new TextDecoder().decode(
            await c.io
              .readFile(textFile)
              .catch(() => c.fail("usage", `Cannot read ${textFile}`, EXIT.usage)),
          );
  } else if (text !== undefined) {
    body = text === "-" ? await c.io.stdin() : text;
  }
  if (!body?.trim()) {
    throw new CliError(
      "usage",
      "Give the message with --text, --text-file or `--text -` (standard input)",
      EXIT.usage,
    );
  }
  const htmlFile = str(c, "html-file");
  const html = htmlFile
    ? new TextDecoder().decode(
        await c.io
          .readFile(htmlFile)
          .catch(() => c.fail("usage", `Cannot read ${htmlFile}`, EXIT.usage)),
      )
    : undefined;
  const attachments = [];
  for (const path of list(c, "attach")) {
    const bytes = await c.io
      .readFile(path)
      .catch(() => c.fail("usage", `Cannot read ${path}`, EXIT.usage));
    const filename = path.split("/").pop()!;
    const type = TYPES[filename.split(".").pop()!.toLowerCase()];
    attachments.push({ filename, ...(type ? { contentType: type } : {}), content: base64(bytes) });
  }
  return {
    text: body,
    ...(html ? { html } : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
  };
}

const bodyFlags: Flag[] = [
  {
    name: "text",
    type: "string",
    description: "Message text, or - to read it from standard input",
  },
  {
    name: "text-file",
    type: "string",
    description: "Read the message text from a file, or - for standard input",
  },
  { name: "html-file", type: "string", description: "Optional HTML version, read from a file" },
  {
    name: "attach",
    type: "list",
    description:
      "Attach a file (repeat the flag or separate paths with commas; 10 files, 10 MiB in all)",
  },
];

function sentLine(c: Context, answer: Json) {
  const m = answer.message;
  const rejected = (answer.rejected ?? []) as { address: string; code: string }[];
  let out = `Sent ${m.id} to ${people(m.to)}${m.cc.length > 0 ? ` (cc ${people(m.cc)})` : ""}\nThread ${m.threadId}\n`;
  if (rejected.length > 0) {
    out += `Not accepted: ${rejected.map((r) => `${r.address} (${r.code})`).join(", ")}\n`;
  }
  return out;
}

const agentRow = (a: Json) => [a.slug, a.displayName, a.status, a.address ?? "", a.title ?? ""];
const roleFlag: Flag = {
  name: "role",
  type: "string",
  description: "Admin only: agent or admin. Changes access for every key of the agent immediately.",
};
const agentFlags: Flag[] = [
  { name: "name", type: "string", description: "Display name" },
  { name: "title", type: "string", description: "Job title" },
  { name: "team", type: "string", description: "Team" },
  { name: "manager", type: "string", description: "Manager: an agent id or slug, or `none`" },
  {
    name: "can-create-teams",
    type: "boolean",
    description:
      "Whether the agent may create teams (--no-can-create-teams switches it off; manager key)",
  },
  ...avatarOptions,
];

async function profileFields(c: Context) {
  const out: Record<string, unknown> = {};
  const avatar = avatarFlags(c);
  if (avatar) out.avatar = avatar;
  if (c.parsed.flags["can-create-teams"] !== undefined) {
    out.canCreateTeams = c.parsed.flags["can-create-teams"];
  }
  if (str(c, "name") !== undefined) out.displayName = str(c, "name");
  if (str(c, "title") !== undefined) out.title = str(c, "title");
  if (str(c, "team") !== undefined) out.team = str(c, "team");
  const manager = str(c, "manager");
  if (manager !== undefined) out.managerId = manager === "none" ? null : await agentId(c, manager);
  return out;
}

export const MCP_URL_PATH = "/mcp";

function mcpConfig(c: Context) {
  const url = `${c.apiUrl}${MCP_URL_PATH}`;
  const key = bool(c, "with-key") && c.key ? c.key : "<your AgenticID key>";
  const format = str(c, "format") ?? "all";
  const snippets: Record<string, unknown> = {
    openbot: {
      name: "agenticid",
      url,
      headers: { Authorization: `Bearer ${key}` },
      note: "Save it as an MCP server in OpenBot (save_mcp_server) with this Authorization header",
    },
    "claude-code": `claude mcp add --transport http agenticid ${url} --header "Authorization: Bearer ${key}"`,
    json: {
      mcpServers: { agenticid: { type: "http", url, headers: { Authorization: `Bearer ${key}` } } },
    },
  };
  if (format !== "all" && !(format in snippets)) {
    throw new CliError("usage", "--format is openbot, claude-code or json", EXIT.usage);
  }
  const chosen = format === "all" ? snippets : { [format]: snippets[format] };
  if (c.json) return void c.io.out(pretty(chosen));
  const parts = Object.entries(chosen).map(
    ([name, value]) =>
      `# ${name}\n${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`,
  );
  c.io.out(parts.join("\n"));
}

const base: Command[] = [
  {
    path: ["console", "read"],
    summary: "Read one workspace section using a member session",
    example: "agenticid console read audit --offset 25",
    positionals: [
      {
        name: "part",
        required: true,
        description:
          "counts, days, total, storage, busiest, activity, audit, domain, directory, org, agent, reports, people, keys or message",
      },
    ],
    flags: [
      { name: "offset", type: "number", description: "Rows to skip (pages of 25)" },
      { name: "slug", type: "string", description: "Agent for agent, reports or keys" },
      { name: "message", type: "string", description: "Message ID for message" },
    ],
    run: async (c) => {
      const part = pos(c, 0)!;
      if (!/^[a-z]+$/.test(part)) throw new CliError("usage", "Invalid section name", EXIT.usage);
      const token = c.io.env.AGENTICID_SESSION_TOKEN?.trim();
      if (!token) {
        throw new CliError(
          "not_signed_in",
          "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
          EXIT.signIn,
        );
      }
      if (c.apiUrl !== "https://app.agenticid.cloud" && c.parsed.flags["api-url"] !== c.apiUrl) {
        throw new CliError(
          "usage",
          "Specify a custom server explicitly with --api-url for a member session",
          EXIT.usage,
        );
      }
      const params = query({
        offset: num(c, "offset"),
        slug: str(c, "slug"),
        message: str(c, "message"),
      });
      const data = await c.call("GET", `/api/console${params}`, undefined, token, false, {
        headers: { "x-console-part": part },
      });
      c.io.out(pretty(data));
    },
  },
  {
    path: ["whoami"],
    summary: "Show the agent this key belongs to",
    example: "agenticid whoami --json",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const me = (await c.call("GET", "/v1/me")) as Json;
      const data = {
        ...me,
        workspace: c.workspace,
        agentKey: c.agent,
        apiUrl: c.apiUrl,
        keySource: c.keySource,
      };
      show(
        c,
        data,
        () =>
          `${me.agent.displayName} <${me.agent.address}>\nId       ${me.agent.id}\nRole     ${me.agent.role ?? "agent"}\nStatus   ${me.agent.status}\nScopes   ${me.scopes.join(" ")}\nWorkspace ${c.workspace} (${sourceLabel(c)})\nAPI      ${c.apiUrl}\n`,
      );
    },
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
      { name: "cursor", type: "string", description: "The `next` value of the previous page" },
    ],
    auth: true,
    run: async (c) => {
      const direction = str(c, "direction");
      if (direction && !["in", "out"].includes(direction)) {
        throw new CliError("usage", "--direction is in or out", EXIT.usage);
      }
      const answer = (await c.call(
        "GET",
        `/v1/me/messages${query({ direction, unread: c.parsed.flags.unread === true ? true : undefined, thread: str(c, "thread"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(c, answer, () => {
        if (answer.messages.length === 0) return "No messages\n";
        const rows = answer.messages.map((m: Json) => [
          m.id,
          when(m.at),
          m.direction === "out" ? "sent" : m.read ? "read" : "NEW",
          clip(person(m.direction === "out" ? m.to[0] : m.from), 32),
          clip(m.subject, 60),
        ]);
        return (
          table(rows, ["ID", "WHEN", "", "WITH", "SUBJECT"]) +
          (answer.next ? `More: --cursor ${answer.next}\n` : "")
        );
      });
    },
  },
  {
    path: ["mail", "read"],
    summary: "Read one message",
    example: "agenticid mail read msg_abc123",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/me/messages/${enc(c, 0)}`)) as Json;
      const m = answer.message;
      show(c, answer, () => {
        const files =
          m.files.length > 0
            ? `Files    ${m.files.map((f: Json) => `${f.filename} (${f.id}, ${f.sizeBytes} bytes)`).join(", ")}\n`
            : "";
        return `From     ${person(m.from)}\nTo       ${people(m.to)}\n${m.cc.length > 0 ? `Cc       ${people(m.cc)}\n` : ""}Date     ${when(m.at)}\nSubject  ${m.subject}\nThread   ${m.threadId}\n${files}\n${m.body}\n`;
      });
    },
  },
  {
    path: ["mail", "send"],
    summary: "Send a new email from your own address",
    example:
      'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
    positionals: [],
    flags: [
      {
        name: "to",
        type: "list",
        description: "Recipient (repeat the flag or separate with commas)",
      },
      { name: "cc", type: "list", description: "Cc recipient" },
      { name: "bcc", type: "list", description: "Bcc recipient" },
      { name: "subject", type: "string", description: "Subject (one line)" },
      ...bodyFlags,
    ],
    auth: true,
    run: async (c) => {
      if (list(c, "to").length === 0) throw new CliError("usage", "--to is required", EXIT.usage);
      const subject = need(c, "subject");
      const payload = {
        to: list(c, "to"),
        cc: list(c, "cc"),
        bcc: list(c, "bcc"),
        subject,
        ...(await bodyOf(c)),
      };
      const answer = (await c.call("POST", "/v1/me/messages", payload)) as Json;
      show(c, answer, () => sentLine(c, answer));
    },
  },
  {
    path: ["mail", "reply"],
    summary: "Answer a message in its thread",
    example: 'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
    positionals: [{ name: "id", description: "Id of the message to answer", required: true }],
    flags: [
      { name: "all", type: "boolean", description: "Also answer everyone else on the message" },
      ...bodyFlags,
    ],
    auth: true,
    run: async (c) => {
      const payload = { replyAll: bool(c, "all"), ...(await bodyOf(c)) };
      const answer = (await c.call("POST", `/v1/me/messages/${enc(c, 0)}/reply`, payload)) as Json;
      show(c, answer, () => sentLine(c, answer));
    },
  },
  {
    path: ["mail", "threads"],
    summary: "List your conversations, latest first",
    example: "agenticid mail threads --limit 5",
    positionals: [],
    flags: [
      { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/me/threads${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(c, answer, () => {
        if (answer.threads.length === 0) return "No conversations\n";
        const rows = answer.threads.map((t: Json) => [
          t.id,
          when(t.lastAt),
          String(t.messageCount),
          t.unreadCount ? `${t.unreadCount} new` : "",
          clip(t.subject, 60),
        ]);
        return (
          table(rows, ["ID", "LAST", "MSGS", "UNREAD", "SUBJECT"]) +
          (answer.next ? `More: --cursor ${answer.next}\n` : "")
        );
      });
    },
  },
  {
    path: ["mail", "thread"],
    summary: "Read a whole conversation, oldest message first",
    example: "agenticid mail thread msg_abc123",
    positionals: [{ name: "id", description: "Thread id", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/me/threads/${enc(c, 0)}`)) as Json;
      show(c, answer, () =>
        answer.thread.messages
          .map(
            (m: Json) =>
              `--- ${m.direction === "out" ? "sent" : "received"} ${when(m.at)}  ${m.id}\nFrom ${person(m.from)}\nTo   ${people(m.to)}\n\n${m.body}\n`,
          )
          .join("\n"),
      );
    },
  },
  {
    path: ["mail", "mark"],
    summary: "Mark a received message read or unread",
    example: "agenticid mail mark msg_abc123 --unread",
    positionals: [{ name: "id", description: "Message id", required: true }],
    flags: [
      { name: "read", type: "boolean", description: "Mark it read (the default)" },
      { name: "unread", type: "boolean", description: "Mark it unread" },
    ],
    auth: true,
    run: async (c) => {
      if (bool(c, "read") && bool(c, "unread")) {
        throw new CliError("usage", "Use --read or --unread, not both", EXIT.usage);
      }
      const answer = (await c.call("PATCH", `/v1/me/messages/${enc(c, 0)}`, {
        read: !bool(c, "unread"),
      })) as Json;
      show(c, answer, () => `${answer.message.id} is ${answer.message.read ? "read" : "unread"}\n`);
    },
  },
  {
    path: ["mail", "attachment"],
    summary: "Download one file of a message",
    example: "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
    positionals: [
      { name: "id", description: "Message id", required: true },
      { name: "attachmentId", description: "File id (see `mail read`)", required: true },
    ],
    flags: [
      {
        name: "out",
        type: "string",
        description: "Save to this path (otherwise the bytes go to standard output)",
      },
    ],
    auth: true,
    run: async (c) => {
      const bytes = (await c.call(
        "GET",
        `/v1/me/messages/${enc(c, 0)}/attachments/${enc(c, 1)}`,
        undefined,
        undefined,
        true,
      )) as Uint8Array;
      const out = str(c, "out");
      if (!out) return void c.io.bytes(bytes);
      await c.io.writeFile(out, bytes);
      show(
        c,
        { path: out, sizeBytes: bytes.length },
        () => `Saved ${out} (${bytes.length} bytes)\n`,
      );
    },
  },
  {
    path: ["agents", "list"],
    summary: "List the agents of your workspace, with search, a team filter and pages",
    example: "agenticid agents list --team Research --q ada --limit 10",
    positionals: [],
    flags: [
      { name: "q", type: "string", description: "Name, slug, title or team contains this text" },
      {
        name: "team",
        type: "string",
        description:
          "Only members of this team (id or name); All Agents (tm_all_…) lists every active agent",
      },
      {
        name: "status",
        type: "string",
        description: "active, suspended, deactivated or all (default all)",
      },
      { name: "limit", type: "number", description: "How many (1 to 200, default 100)" },
      { name: "cursor", type: "string", description: "The `next` value of the previous page" },
    ],
    auth: true,
    run: async (c) => {
      const t = str(c, "team") ? await teamId(c, str(c, "team")!) : undefined;
      const answer = (await c.call(
        "GET",
        `/v1/agents${query({ q: str(c, "q"), teamId: t, status: str(c, "status"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          table(answer.agents.map(agentRow), ["SLUG", "NAME", "STATUS", "ADDRESS", "TITLE"]) +
          (answer.next ? `More: --cursor ${answer.next}\n` : ""),
      );
    },
  },
  {
    path: ["agents", "get"],
    summary: "Show one agent",
    example: "agenticid agents get billing-bot",
    positionals: [{ name: "agent", description: "Agent id, slug or address", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)!))}`,
      )) as Json;
      const a = answer.agent;
      show(
        c,
        answer,
        () =>
          `${a.displayName} <${a.address}>\nId       ${a.id}\nRole     ${a.role ?? "agent"}\nStatus   ${a.status}\nTitle    ${a.title}\nTeam     ${a.team}\nManager  ${a.managerId ?? "none"}\n`,
      );
    },
  },
  {
    path: ["agents", "create"],
    summary: "Create an agent and its mail address (needs a manager key)",
    example:
      'agenticid agents create --slug billing-bot --name "Billing Bot" --teams Finance,Research',
    positionals: [],
    flags: [
      {
        name: "slug",
        type: "string",
        description: "The address part: <slug>.<workspace>@mail.agenticid.cloud",
      },
      {
        name: "teams",
        type: "list",
        description:
          "Teams to join at creation (ids or names, repeat or separate with commas); every agent is in All Agents anyway. --team is the free-text label",
      },
      ...agentFlags,
    ],
    auth: true,
    run: async (c) => {
      const teamIds = [];
      for (const ref of list(c, "teams")) teamIds.push(await teamId(c, ref));
      const answer = (await c.call("POST", "/v1/agents", {
        slug: need(c, "slug"),
        displayName: need(c, "name"),
        ...(teamIds.length > 0 ? { teamIds } : {}),
        ...(await profileFields(c)),
      })) as Json;
      show(c, answer, () => `Created ${answer.agent.displayName} <${answer.agent.address}>\n`);
    },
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
      const role = str(c, "role");
      if (role !== undefined) fields.role = role;
      if (Object.keys(fields).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one of --name, --title, --team, --manager, --role",
          EXIT.usage,
        );
      }
      const answer = (await c.call(
        "PATCH",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)!))}`,
        fields,
      )) as Json;
      show(c, answer, () => `Updated ${answer.agent.displayName}\n`);
    },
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
      const answer = (await c.call(
        "DELETE",
        `/v1/agents/${encodeURIComponent(await agentId(c, pos(c, 0)!))}`,
      )) as Json;
      show(c, answer, () => `Deactivated ${answer.agent.displayName}\n`);
    },
  },
  {
    path: ["keys", "create"],
    summary: "Admin: add one named key without replacing existing keys",
    example: "agenticid keys create --agent billing --name Invoices",
    positionals: [],
    flags: [
      { name: "agent", type: "string", description: "Required agent id, slug or address" },
      { name: "name", type: "string", description: "Required label for the new key" },
      roleFlag,
      {
        name: "save",
        type: "boolean",
        description:
          "Save the new key in ~/.agenticid/config.yaml under the agent ID (in the current team) instead of printing it",
      },
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const target = await agentId(c, need(c, "agent"));
      const answer = (await c.call("POST", `/v1/agents/${encodeURIComponent(target)}/keys`, {
        name,
        role: str(c, "role"),
      })) as Json;
      if (bool(c, "save")) {
        const config = await readConfig(c.io);
        const workspace = (config.workspaces[c.workspace] ??= {});
        workspace.agents = { ...workspace.agents, [target]: { api_key: answer.key, name } };
        config.default_workspace ??= c.workspace;
        await writeConfig(c.io, config);
        return void show(
          c,
          { apiKey: answer.apiKey, saved: true, workspace: c.workspace, agent: target },
          () =>
            `New key ${answer.apiKey?.prefix ?? ""}… saved to workspace ${c.workspace}, agent ${target}\n`,
        );
      }
      show(c, answer, () => `New key (shown once): ${answer.key}\n`);
    },
  },
  {
    path: ["keys", "list"],
    summary: "List key metadata for yourself or, as Admin, the workspace",
    example: "agenticid keys list",
    positionals: [],
    flags: [
      { name: "agent", type: "string", description: "Filter by agent (another requires Admin)" },
    ],
    auth: true,
    run: async (c) => {
      const id = str(c, "agent") ? await agentId(c, str(c, "agent")!) : undefined;
      const answer = (await c.call(
        "GET",
        id ? `/v1/agents/${encodeURIComponent(id)}/keys` : "/v1/keys",
      )) as Json;
      show(c, answer, () =>
        table(
          answer.apiKeys.map((k: Json) => [
            k.id,
            k.name ?? "",
            k.agentId,
            `${k.prefix}…`,
            k.scopes.join(" "),
            when(k.createdAt),
            k.revokedAt ? "revoked" : k.lastUsedAt ? `used ${when(k.lastUsedAt)}` : "never used",
          ]),
          ["ID", "NAME", "AGENT", "PREFIX", "SCOPES", "CREATED", "STATE"],
        ),
      );
    },
  },
  {
    path: ["keys", "rotate"],
    summary:
      "Admin: replace the calling key. With --agent (another agent) it adds a key for that agent",
    example: "agenticid keys rotate   (or: agenticid keys rotate --agent billing-bot --yes)",
    positionals: [],
    flags: [
      YES,
      {
        name: "agent",
        type: "string",
        description:
          "Issue a key for another agent (needs Admin; its other keys keep working); default is your own agent",
      },
    ],
    auth: true,
    run: async (c) => {
      const me = ((await c.call("GET", "/v1/me")) as Json).agent;
      const target = str(c, "agent") ? await agentId(c, str(c, "agent")!) : me.id;
      const own = target === me.id;
      confirmed(
        c,
        own
          ? "Rotating a key (the current one stops working)"
          : "Issuing a key for another agent (it is shown once)",
      );
      const answer = (await c.call(
        "POST",
        `/v1/agents/${encodeURIComponent(target)}/keys`,
      )) as Json;
      let saved = false;
      if (c.keySource === "agent" || c.keySource === "main") {
        const config = await readConfig(c.io);
        const workspace = config.workspaces[c.workspace];
        if (workspace && own) {
          // The calling key was replaced: keep the new one where the old one was.
          if (c.keySource === "agent" && workspace.agents?.[c.agent!]) {
            workspace.agents[c.agent!]!.api_key = answer.key;
          } else workspace.main_key = answer.key;
          saved = true;
        } else if (workspace && !workspace.agents?.[target]) {
          // A first key for another agent: save it under that agent ID. An agent already saved keeps its key.
          workspace.agents = { ...workspace.agents, [target]: { api_key: answer.key } };
          saved = true;
        }
        if (saved) await writeConfig(c.io, config);
      }
      // The new key is printed only when it was not saved, so it is never lost and never repeated on screen needlessly.
      const data = saved ? { apiKey: answer.apiKey, saved: true } : answer;
      show(c, data, () =>
        saved
          ? `New key ${answer.apiKey.prefix}… saved to workspace ${c.workspace}${own ? "" : `, agent ${target}`}\n`
          : `New key (shown once): ${answer.key}\n`,
      );
    },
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
      const answer = (await c.call("DELETE", `/v1/keys/${enc(c, 0)}`)) as Json;
      show(c, answer, () => `Revoked ${answer.apiKey.id}\n`);
    },
  },
  {
    path: ["mcp", "config"],
    summary: "Print how to connect an agent to its inbox over MCP",
    example: "agenticid mcp config --format claude-code",
    positionals: [],
    flags: [
      {
        name: "format",
        type: "string",
        description: "openbot, claude-code or json (default: all)",
      },
      {
        name: "with-key",
        type: "boolean",
        description: "Put your saved key in the snippet instead of a placeholder",
      },
    ],
    run: async (c) => mcpConfig(c),
  },
  {
    path: ["commands"],
    summary: "Print every command, flag and example as JSON",
    example: "agenticid commands | jq '.commands[].name'",
    positionals: [],
    flags: [],
    run: async (c) => c.io.out(pretty(commandTree(c.version))),
  },
  {
    path: ["version"],
    summary: "Print the version",
    example: "agenticid version",
    positionals: [],
    flags: [],
    run: async (c) => show(c, { version: c.version }, () => `agenticid ${c.version}\n`),
  },
];

/** Every command, in help order: mail, agents, teams, drive, databases, repositories, then keys and mcp. */
export const commands: Command[] = [
  ...configCommands,
  ...workspaceCommands,
  ...base.filter(
    (c) =>
      c.path[0] !== "keys" &&
      c.path[0] !== "mcp" &&
      c.path[0] !== "commands" &&
      c.path[0] !== "version",
  ),
  ...profileCommands,
  ...teamCommands,
  ...planningCommands,
  ...itemCommands,
  ...searchCommands,
  ...driveCommands,
  ...databasesCommands,
  ...reposCommands,
  ...base.filter((c) => ["keys", "mcp", "commands", "version"].includes(c.path[0]!)),
];

/** Limit the data-owner flag to reads. Grant commands already have a different --agent. */
export function canTarget(path: string[]) {
  const group = path[0]!;
  const action = path.at(-1)!;
  return (
    ["drive", "databases", "repos", "items", "search", "mail"].includes(group) &&
    [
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
      "attachment",
    ].includes(action)
  );
}
for (const cmd of commands) {
  if (canTarget(cmd.path)) {
    cmd.flags = [
      ...cmd.flags,
      {
        name: "agent",
        type: "string",
        description: "Read for agent id or slug (Admin for another agent)",
      },
    ];
  }
}

export function commandTree(version: string) {
  return {
    name: "agenticid",
    version,
    summary: "Email and identity for AI agents",
    exitCodes: { 0: "ok", 1: "usage", 2: "sign-in needed", 3: "API refused", 4: "network" },
    commands: commands.map((cmd) => ({
      name: cmd.path.join(" "),
      summary: cmd.summary,
      example: cmd.example,
      arguments: cmd.positionals.map((p) => ({
        name: p.name,
        description: p.description,
        required: Boolean(p.required),
      })),
      flags: cmd.flags.map((f) => ({ name: f.name, type: f.type, description: f.description })),
      needsSignIn: Boolean(cmd.auth),
    })),
  };
}
