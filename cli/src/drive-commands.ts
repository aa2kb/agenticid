import { agentId, bool, enc, need, num, pos, query, show, str, YES, confirmed } from "./helpers";
import type { Json } from "./helpers";
/** The commands for Drive: drives, folders, files, grants and ownership. Each one is one API call (or a name lookup before it). */
import { clip, table } from "./render";
import { teamId } from "./teams-commands";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";

const PAGE: Flag[] = [
  { name: "limit", type: "number", description: "How many (1 to 500)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" },
];

const DRIVE_ARG = {
  name: "drive",
  description: "Drive id (drv_…) or its exact name; `My Drive` is yours",
  required: true,
};
const NODE_ARG = {
  name: "node",
  description: "File or folder id (nd_…, see `drive ls`)",
  required: true,
};

/** A drive by id (drv_…) or by its exact name among the drives you can see. */
async function driveId(c: Context, ref: string): Promise<string> {
  if (ref.startsWith("drv_")) return ref;
  const { drives } = (await c.call("GET", "/v1/drives")) as Json;
  const found = drives.filter((d: Json) => d.name.toLowerCase() === ref.toLowerCase());
  if (found.length !== 1) {
    throw new CliError(
      "not_found",
      `No single drive named "${ref}" (use its id, which starts with drv_)`,
      EXIT.refused,
    );
  }
  return found[0].id;
}

const drive = async (c: Context, i = 0) => encodeURIComponent(await driveId(c, pos(c, i)!));

const size = (n: number | null) =>
  n === null
    ? ""
    : n < 1024
      ? `${n} B`
      : n < 1_048_576
        ? `${(n / 1024).toFixed(1)} KiB`
        : `${(n / 1_048_576).toFixed(1)} MiB`;
const iso = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace("T", " ")
    .replace(/:\d\d\.\d+Z$/, "Z");
const driveRow = (d: Json) => [
  d.id,
  d.name,
  d.kind === "private" ? "private" : "shared",
  d.role,
  d.owner.name,
  d.storage,
];
const DRIVE_HEAD = ["ID", "NAME", "KIND", "YOUR ROLE", "OWNER", "STORAGE"];
const nodeRow = (n: Json) => [n.id, n.kind, n.name, size(n.size), iso(n.updatedAt)];
const NODE_HEAD = ["ID", "KIND", "NAME", "SIZE", "UPDATED"];
const grantRow = (g: Json) => [
  g.id,
  g.subject.type,
  g.subject.name + (g.subject.archived ? " (archived)" : ""),
  g.role,
];
const GRANT_HEAD = ["ID", "TYPE", "SUBJECT", "ROLE"];
const one = (d: Json) =>
  `${d.name}\nId       ${d.id}\nKind     ${d.kind}\nYour role ${d.role}\nOwner    ${d.owner.name}\nStorage  ${d.storage}\n`;

export const driveCommands: Command[] = [
  {
    path: ["drive", "list"],
    summary: "List your drives: My Drive first, then the Shared Drives you own or were given",
    example: "agenticid drive list",
    positionals: [],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", "/v1/drives")) as Json;
      show(c, answer, () => table(answer.drives.map(driveRow), DRIVE_HEAD));
    },
  },
  {
    path: ["drive", "create"],
    summary: "Create a Shared Drive you own",
    example: 'agenticid drive create --name "Research"',
    positionals: [],
    flags: [{ name: "name", type: "string", description: "The drive's name" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", "/v1/drives", { name: need(c, "name") })) as Json;
      show(
        c,
        answer,
        () =>
          `Created ${answer.drive.name} (${answer.drive.id}), storage ${answer.drive.storage}\n`,
      );
    },
  },
  {
    path: ["drive", "get"],
    summary: "Show one drive you can see, with your role on it",
    example: 'agenticid drive get "My Drive"',
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/drives/${await drive(c)}`)) as Json;
      show(c, answer, () => one(answer.drive));
    },
  },
  {
    path: ["drive", "rename"],
    summary: "Rename a Shared Drive (owner)",
    example: 'agenticid drive rename Research --name "Market research"',
    positionals: [DRIVE_ARG],
    flags: [{ name: "name", type: "string", description: "The new name" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `/v1/drives/${await drive(c)}`, {
        name: need(c, "name"),
      })) as Json;
      show(c, answer, () => `Renamed to ${answer.drive.name}\n`);
    },
  },
  {
    path: ["drive", "provision"],
    summary: "Retry creating a drive's storage bucket (owner or editor); safe to repeat",
    example: "agenticid drive provision Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/drives/${await drive(c)}/provision`)) as Json;
      show(c, answer, () => `${answer.drive.name}: storage ${answer.drive.storage}\n`);
    },
  },
  {
    path: ["drive", "ls"],
    summary: "List the folders and files of a folder, or of the drive's root",
    example: "agenticid drive ls Research --parent nd_abc123 --q report",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
      {
        name: "q",
        type: "string",
        description: "Keep the names that contain this text, in this folder only",
      },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/drives/${await drive(c)}/nodes${query({ parent: str(c, "parent"), q: str(c, "q"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      const where = `/${answer.path.map((n: Json) => n.name).join("/")}`;
      show(
        c,
        answer,
        () =>
          `${where}\n${answer.items.length > 0 ? table(answer.items.map(nodeRow), NODE_HEAD) : "Empty\n"}${answer.next ? `More: --cursor ${answer.next}\n` : ""}`,
      );
    },
  },
  {
    path: ["drive", "mkdir"],
    summary: "Create a folder (owner or editor)",
    example: 'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
    positionals: [DRIVE_ARG],
    flags: [
      { name: "name", type: "string", description: "The folder's name" },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `/v1/drives/${await drive(c)}/folders`, {
        name: need(c, "name"),
        ...(str(c, "parent") ? { parentId: str(c, "parent") } : {}),
      })) as Json;
      show(c, answer, () => `Created folder ${answer.node.name} (${answer.node.id})\n`);
    },
  },
  {
    path: ["drive", "upload"],
    summary: "Upload a file from this computer (owner or editor; up to the API's size limit)",
    example: "agenticid drive upload Research ./report.pdf --parent nd_abc123 --name Q4.pdf",
    positionals: [DRIVE_ARG, { name: "path", description: "The file to upload", required: true }],
    flags: [
      {
        name: "name",
        type: "string",
        description: "The name in the drive (default: the file's own name)",
      },
      { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
    ],
    auth: true,
    run: async (c) => {
      const path = pos(c, 1)!;
      const bytes = await c.io
        .readFile(path)
        .catch(() => c.fail("usage", `Cannot read ${path}`, EXIT.usage));
      const name = str(c, "name") ?? path.split("/").pop()!;
      const answer = (await c.call(
        "POST",
        `/v1/drives/${await drive(c)}/files${query({ name, parent: str(c, "parent") })}`,
        undefined,
        undefined,
        false,
        { bytes },
      )) as Json;
      show(
        c,
        answer,
        () => `Uploaded ${answer.node.name} (${answer.node.id}, ${size(answer.node.size)})\n`,
      );
    },
  },
  {
    path: ["drive", "info"],
    summary: "Show one file's or folder's details",
    example: "agenticid drive info Research nd_abc123",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/drives/${await drive(c)}/files/${enc(c, 1)}`,
      )) as Json;
      const n = answer.node;
      show(
        c,
        answer,
        () =>
          `${n.name}\nId       ${n.id}\nKind     ${n.kind}\nType     ${n.contentType ?? ""}\nSize     ${size(n.size)}\nUpdated  ${iso(n.updatedAt)}\n`,
      );
    },
  },
  {
    path: ["drive", "download"],
    summary: "Download a file's bytes",
    example: "agenticid drive download Research nd_abc123 --out report.pdf",
    positionals: [DRIVE_ARG, NODE_ARG],
    flags: [
      {
        name: "out",
        type: "string",
        description: "Save to this path (otherwise the bytes go to standard output)",
      },
      {
        name: "range",
        type: "string",
        description: "Only these bytes, as an HTTP range, such as bytes=0-1023",
      },
      {
        name: "attachment",
        type: "boolean",
        description: "Ask for the download form instead of the inline preview",
      },
    ],
    auth: true,
    run: async (c) => {
      const path = `/v1/drives/${await drive(c)}/files/${enc(c, 1)}/content${query({ download: bool(c, "attachment") ? "1" : undefined })}`;
      const range = str(c, "range");
      const bytes = (await c.call(
        "GET",
        path,
        undefined,
        undefined,
        true,
        range ? { headers: { range } } : undefined,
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
    path: ["drive", "grants", "list"],
    summary: "Show who has access to a Shared Drive (owner)",
    example: "agenticid drive grants list Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/drives/${await drive(c)}/grants`)) as Json;
      show(
        c,
        answer,
        () =>
          `Owner  ${answer.owner.name}\n${answer.grants.length > 0 ? table(answer.grants.map(grantRow), GRANT_HEAD) : "No grants\n"}`,
      );
    },
  },
  {
    path: ["drive", "grants", "set"],
    summary: "Give an agent or an agent team access, or change its role (owner)",
    example: "agenticid drive grants set Research --agent ada --role editor",
    positionals: [DRIVE_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: an id, slug or address" },
      { name: "team", type: "string", description: "The agent team: an id or its exact name" },
      { name: "role", type: "string", description: "viewer or editor" },
    ],
    auth: true,
    run: async (c) => {
      const agent = str(c, "agent");
      const team = str(c, "team");
      if (!agent === !team) {
        throw new CliError("usage", "Give exactly one of --agent or --team", EXIT.usage);
      }
      const role = need(c, "role");
      if (!["viewer", "editor"].includes(role)) {
        throw new CliError("usage", "--role is viewer or editor", EXIT.usage);
      }
      const body = agent
        ? { subjectType: "agent", subjectId: await agentId(c, agent), role }
        : { subjectType: "team", subjectId: await teamId(c, team!), role };
      const answer = (await c.call("PUT", `/v1/drives/${await drive(c)}/grants`, body)) as Json;
      show(
        c,
        answer,
        () => `${answer.grant.subject.name} is now ${answer.grant.role} (${answer.grant.id})\n`,
      );
    },
  },
  {
    path: ["drive", "grants", "remove"],
    summary: "Remove one grant (owner); the subject's other grants, such as through a team, stay",
    example: "agenticid drive grants remove Research gr_abc123",
    positionals: [
      DRIVE_ARG,
      { name: "grant", description: "Grant id (see `drive grants list`)", required: true },
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "DELETE",
        `/v1/drives/${await drive(c)}/grants/${enc(c, 1)}`,
      )) as Json;
      show(c, answer, () => "Removed\n");
    },
  },
  {
    path: ["drive", "candidates"],
    summary: "List the agents and teams the owner can share the drive with or hand it to",
    example: "agenticid drive candidates Research",
    positionals: [DRIVE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/drives/${await drive(c)}/candidates`)) as Json;
      show(c, answer, () => {
        const rows = [
          ...answer.teams.map((t: Json) => ["team", t.id, t.label]),
          ...answer.agents.map((a: Json) => ["agent", a.id, `${a.name} (${a.slug})`]),
        ];
        return rows.length > 0 ? table(rows, ["TYPE", "ID", "NAME"]) : "Nobody to share with\n";
      });
    },
  },
  {
    path: ["drive", "transfer"],
    summary: "Transfer a Shared Drive to another agent (owner); you keep Editor access",
    example: "agenticid drive transfer Research ada --yes",
    positionals: [
      DRIVE_ARG,
      { name: "agent", description: "The new owner: an id, slug or address", required: true },
    ],
    flags: [YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Transferring a drive's ownership");
      const answer = (await c.call("POST", `/v1/drives/${await drive(c)}/transfer`, {
        agentId: await agentId(c, pos(c, 1)!),
      })) as Json;
      show(
        c,
        answer,
        () => `Transferred ${clip(answer.drive.name, 60)}; your role is now ${answer.drive.role}\n`,
      );
    },
  },
];
