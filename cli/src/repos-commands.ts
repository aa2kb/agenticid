import { agentId, enc, need, num, query, show, str } from "./helpers";
import type { Json } from "./helpers";
/**
 * The commands for Repositories: Git repositories, their branches, files and commits, sharing and your own Git tokens.
 * Each one is one API call (or a name lookup before it); the matrix is. Git
 * itself (clone, fetch, pull, push) is the standard `git` program with a token from `repos tokens create`.
 */
import { clip, table } from "./render";
import { teamId } from "./teams-commands";
import { CliError, EXIT } from "./types";
import type { Command, Context } from "./types";

const REPO_ARG = {
  name: "repository",
  description: "Repository id (rp_…, see `repos list`)",
  required: true,
};
const REF = {
  name: "ref",
  type: "string",
  description: "A branch, tag or commit id (default: the default branch)",
} as const;
const LIMIT = { name: "limit", type: "number", description: "How many (at most 100)" } as const;

const usage = (message: string) => new CliError("usage", message, EXIT.usage);
const repo = (c: Context) => `/v1/repos/${enc(c, 0)}`;
const lines = (rows: string[][], head: string[], empty: string) =>
  rows.length > 0 ? table(rows, head) : `${empty}\n`;
const iso = (ms: number | null) =>
  ms === null
    ? ""
    : new Date(ms)
        .toISOString()
        .replace("T", " ")
        .replace(/:\d\d\.\d+Z$/, "Z");
const firstLine = (text: string) => clip(text.split("\n")[0] ?? "", 72);

const repoLine = (r: Json) =>
  `${r.name}  (${r.id})\n${r.description ? `${r.description}\n` : ""}Owner    ${r.owner.name}\nYou      ${r.role}\nBranch   ${r.defaultBranch}\nLink     ${r.url}\nClone    ${r.cloneUrl}\n`;
const grantLine = (g: Json) => `${g.subject.name} (${g.subject.type}) has ${g.role}: ${g.id}\n`;
const role = (c: Context) => {
  const value = need(c, "role");
  if (value !== "read" && value !== "write") throw usage("--role must be read or write");
  return value;
};

/** Who a grant is for: exactly one of --agent, --team, --user (an id or a member's email). */
async function subject(c: Context): Promise<{ subjectType: string; subjectId: string }> {
  const [agent, team, user] = [str(c, "agent"), str(c, "team"), str(c, "user")];
  if ([agent, team, user].filter((v) => v !== undefined).length !== 1) {
    throw usage("Name exactly one of --agent, --team or --user");
  }
  if (agent !== undefined) return { subjectType: "agent", subjectId: await agentId(c, agent) };
  if (team !== undefined) return { subjectType: "team", subjectId: await teamId(c, team) };
  if (user!.startsWith("us_")) return { subjectType: "user", subjectId: user! };
  const { people } = (await c.call("GET", `${repo(c)}/access/candidates`)) as Json;
  const found = people.find((p: Json) => p.email.toLowerCase() === user!.toLowerCase());
  if (!found) {
    throw new CliError(
      "not_found",
      `No person "${user}" to share with (they must be a member who has signed in)`,
      EXIT.refused,
    );
  }
  return { subjectType: "user", subjectId: found.id };
}

export const reposCommands: Command[] = [
  {
    path: ["repos", "list"],
    summary: "List your Git repositories and those shared with you",
    example: "agenticid repos list --scope shared",
    positionals: [],
    flags: [{ name: "scope", type: "string", description: "mine or shared (default: both)" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/repos${query({ scope: str(c, "scope") })}`)) as Json;
      show(c, answer, () =>
        lines(
          answer.repositories.map((r: Json) => [r.id, r.name, r.role, r.owner.name]),
          ["ID", "NAME", "ROLE", "OWNER"],
          "No repositories",
        ),
      );
    },
  },
  {
    path: ["repos", "create"],
    summary: "Create a private Git repository",
    example: 'agenticid repos create warehouse-sync --description "Nightly stock sync"',
    positionals: [
      {
        name: "name",
        description: "Letters, digits, dots, dashes and underscores",
        required: true,
      },
    ],
    flags: [{ name: "description", type: "string", description: "What it is for" }],
    auth: true,
    run: async (c) => {
      const description = str(c, "description");
      const answer = (await c.call("POST", "/v1/repos", {
        name: c.parsed.positionals[0],
        ...(description === undefined ? {} : { description }),
      })) as Json;
      show(c, answer, () => repoLine(answer.repository));
    },
  },
  {
    path: ["repos", "get"],
    summary: "One repository, your role and its links (Read)",
    example: "agenticid repos get rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", repo(c))) as Json;
      show(c, answer, () => repoLine(answer.repository));
    },
  },
  {
    path: ["repos", "connect"],
    summary: "How to connect to a repository with Git (Read)",
    example: "agenticid repos connect rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/connection`)) as Json;
      const x = answer.connection;
      show(
        c,
        answer,
        () =>
          `Remote     ${x.cloneUrl}\nUsername   ${x.username}\nPassword   ${x.password}\nScopes     ${x.tokenScopes.join(", ")}\n\n${x.commands.clone}\n# or, with the token in AGENTICID_GIT_TOKEN:\n${x.commands.cloneWithToken}\n`,
      );
    },
  },
  {
    path: ["repos", "branches", "list"],
    summary: "List a repository's branches (Read)",
    example: "agenticid repos branches list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/branches`)) as Json;
      show(c, answer, () =>
        lines(
          answer.branches.map((b: Json) => [b.name, b.sha.slice(0, 7), b.default ? "default" : ""]),
          ["BRANCH", "COMMIT", ""],
          "No branches yet",
        ),
      );
    },
  },
  {
    path: ["repos", "files", "list"],
    summary: "List the files of a folder, at a branch or commit (Read)",
    example: "agenticid repos files list rp_abc123 --path src",
    positionals: [REPO_ARG],
    flags: [REF, { name: "path", type: "string", description: "A folder (default: the root)" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${repo(c)}/files${query({ ref: str(c, "ref"), path: str(c, "path") })}`,
      )) as Json;
      show(c, answer, () =>
        lines(
          answer.entries.map((e: Json) => [
            e.type === "folder" ? `${e.name}/` : e.name,
            e.lastCommit ? firstLine(e.lastCommit.message) : "",
          ]),
          ["NAME", "LAST COMMIT"],
          answer.commit ? "No files" : "This repository is empty",
        ),
      );
    },
  },
  {
    path: ["repos", "download"],
    summary: "Stream a repository file to disk, including files above the JSON preview limit",
    example: "agenticid repos download rp_abc123 --path README.md --out README.md",
    positionals: [REPO_ARG],
    flags: [
      REF,
      { name: "path", type: "string", description: "File path" },
      { name: "out", type: "string", description: "Destination file" },
      { name: "range", type: "string", description: "Byte range, for example bytes=0-1023" },
    ],
    run: async (c) => {
      const file = need(c, "out");
      const range = str(c, "range");
      const data = await c.call(
        "GET",
        `${repo(c)}/content${query({ path: need(c, "path"), ref: str(c, "ref") })}`,
        undefined,
        undefined,
        true,
        { headers: range ? { range } : {} },
      );
      await c.io.writeFile(file, data as Uint8Array);
      c.io.out(`${JSON.stringify({ file })}\n`);
    },
  },
  {
    path: ["repos", "files", "get"],
    summary: "Print a file (Read)",
    example: "agenticid repos files get rp_abc123 README.md",
    positionals: [
      REPO_ARG,
      { name: "path", description: "The file, like src/index.ts", required: true },
    ],
    flags: [REF],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${repo(c)}/file${query({ path: c.parsed.positionals[1], ref: str(c, "ref") })}`,
      )) as Json;
      const f = answer.file;
      show(c, answer, () =>
        f.content === null
          ? `${f.path} is ${f.size} bytes: clone the repository to read it\n`
          : f.encoding === "base64"
            ? `${f.path} is binary, ${f.size} bytes (use --json for its base64)\n`
            : f.content,
      );
    },
  },
  {
    path: ["repos", "commits", "list"],
    summary: "List commits, newest first (Read)",
    example: "agenticid repos commits list rp_abc123 --ref main --limit 20",
    positionals: [REPO_ARG],
    flags: [
      REF,
      LIMIT,
      {
        name: "offset",
        type: "number",
        description: "Skip this many (the `next` value of the previous page)",
      },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${repo(c)}/commits${query({ ref: str(c, "ref"), limit: num(c, "limit"), offset: num(c, "offset") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.commits.map((x: Json) => [
              x.sha.slice(0, 7),
              x.author.name,
              iso(x.authoredAt),
              firstLine(x.message),
            ]),
            ["COMMIT", "AUTHOR", "WHEN", "MESSAGE"],
            "No commits yet",
          ) + (answer.next === null ? "" : `More: --offset ${answer.next}\n`),
      );
    },
  },
  {
    path: ["repos", "commits", "get"],
    summary: "One commit (Read)",
    example: "agenticid repos commits get rp_abc123 0123456789abcdef0123456789abcdef01234567",
    positionals: [
      REPO_ARG,
      { name: "sha", description: "The full 40 character commit id", required: true },
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/commits/${enc(c, 1)}`)) as Json;
      const x = answer.commit;
      show(
        c,
        answer,
        () =>
          `commit ${x.sha}\nAuthor  ${x.author.name} <${x.author.email}>\nDate    ${iso(x.authoredAt)}\n\n${x.message.trim()}\n\n${x.changes.map((f: Json) => `${f.change.padEnd(9)}${f.path}`).join("\n")}${x.changesTruncated ? "\n(more files not shown)" : ""}\n`,
      );
    },
  },
  {
    path: ["repos", "access", "list"],
    summary: "Who has access to a repository (owner)",
    example: "agenticid repos access list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/access`)) as Json;
      show(
        c,
        answer,
        () =>
          `Owner ${answer.owner.name}\n${lines(
            answer.access.map((g: Json) => [g.id, g.subject.name, g.subject.type, g.role]),
            ["GRANT", "NAME", "TYPE", "ROLE"],
            "Not shared",
          )}`,
      );
    },
  },
  {
    path: ["repos", "access", "candidates"],
    summary: "The agents, teams and people a repository can be shared with (owner)",
    example: "agenticid repos access candidates rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/access/candidates`)) as Json;
      const rows = [
        ...answer.agents.map((a: Json) => ["agent", a.id, a.name]),
        ...answer.teams.map((t: Json) => ["team", t.id, t.name]),
        ...answer.people.map((p: Json) => ["user", p.id, `${p.name} <${p.email}>`]),
      ];
      show(c, answer, () => lines(rows, ["TYPE", "ID", "NAME"], "Nobody to share with"));
    },
  },
  {
    path: ["repos", "access", "grant"],
    summary: "Give an agent, team or person Read or Write (owner)",
    example: [
      "agenticid repos access grant rp_abc123 --agent ada --role read",
      "agenticid repos access grant rp_abc123 --team Finance --role write",
      "agenticid repos access grant rp_abc123 --user ada@example.com --role read",
    ].join("\n"),
    positionals: [REPO_ARG],
    flags: [
      { name: "agent", type: "string", description: "Agent id, slug or address" },
      { name: "team", type: "string", description: 'Team id or name, like "All Agents"' },
      { name: "user", type: "string", description: "A person: user id (us_…) or email" },
      { name: "role", type: "string", description: "read or write" },
    ],
    auth: true,
    run: async (c) => {
      const wanted = role(c);
      const answer = (await c.call("POST", `${repo(c)}/access`, {
        ...(await subject(c)),
        role: wanted,
      })) as Json;
      show(c, answer, () => grantLine(answer.grant));
    },
  },
  {
    path: ["repos", "access", "update"],
    summary: "Change a grant between Read and Write (owner)",
    example: "agenticid repos access update rp_abc123 rg_abc123 --role read",
    positionals: [
      REPO_ARG,
      { name: "grant", description: "Grant id (rg_…, see `repos access list`)", required: true },
    ],
    flags: [{ name: "role", type: "string", description: "read or write" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `${repo(c)}/access/${enc(c, 1)}`, {
        role: role(c),
      })) as Json;
      show(c, answer, () => grantLine(answer.grant));
    },
  },
  {
    path: ["repos", "access", "revoke"],
    summary: "Remove a grant (owner)",
    example: "agenticid repos access revoke rp_abc123 rg_abc123",
    positionals: [REPO_ARG, { name: "grant", description: "Grant id (rg_…)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("DELETE", `${repo(c)}/access/${enc(c, 1)}`)) as Json;
      show(c, answer, () => `Removed ${answer.id}\n`);
    },
  },
  {
    path: ["repos", "tokens", "list"],
    summary: "Your Git tokens for a repository (never anyone else's)",
    example: "agenticid repos tokens list rp_abc123",
    positionals: [REPO_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${repo(c)}/tokens`)) as Json;
      show(c, answer, () =>
        lines(
          answer.tokens.map((t: Json) => [t.id, t.prefix, t.scope, t.status, iso(t.expiresAt)]),
          ["ID", "TOKEN", "SCOPE", "STATUS", "EXPIRES"],
          "No tokens yet",
        ),
      );
    },
  },
  {
    path: ["repos", "tokens", "create"],
    summary: "Create a Git token for yourself; its secret is printed once",
    example: "agenticid repos tokens create rp_abc123 --scope write --expires-in 3600",
    positionals: [REPO_ARG],
    flags: [
      {
        name: "scope",
        type: "string",
        description: "read (clone, fetch, pull) or write (also push)",
      },
      { name: "expires-in", type: "number", description: "Seconds, 60 to 7776000 (default 86400)" },
    ],
    auth: true,
    run: async (c) => {
      const scope = need(c, "scope");
      if (scope !== "read" && scope !== "write") throw usage("--scope must be read or write");
      const expiresIn = num(c, "expires-in");
      const answer = (await c.call("POST", `${repo(c)}/tokens`, {
        scope,
        ...(expiresIn === undefined ? {} : { expiresIn }),
      })) as Json;
      show(
        c,
        answer,
        () =>
          `${answer.secret}\n\nShown once. Use it as the Git password (any username). It expires ${iso(answer.token.expiresAt)}.\n`,
      );
    },
  },
  {
    path: ["repos", "tokens", "revoke"],
    summary: "Revoke one of your Git tokens",
    example: "agenticid repos tokens revoke rp_abc123 rt_abc123",
    positionals: [
      REPO_ARG,
      { name: "token", description: "Token id (rt_…, see `repos tokens list`)", required: true },
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("DELETE", `${repo(c)}/tokens/${enc(c, 1)}`)) as Json;
      show(c, answer, () => `Revoked ${answer.id}\n`);
    },
  },
  {
    path: ["repos", "activity"],
    summary: "What happened to a repository, as far as you may see it",
    example: "agenticid repos activity rp_abc123",
    positionals: [REPO_ARG],
    flags: [
      LIMIT,
      { name: "cursor", type: "string", description: "The `next` value of the previous page" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${repo(c)}/activity${query({ limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.events.map((e: Json) => [
              e.at.replace("T", " ").slice(0, 16),
              e.title,
              e.actor.name,
              [e.subject?.name, e.detail].filter(Boolean).join(" · "),
            ]),
            ["WHEN", "WHAT", "BY", "ABOUT"],
            "Nothing yet",
          ) + (answer.next ? `More: --cursor ${answer.next}\n` : ""),
      );
    },
  },
];
