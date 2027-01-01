import { notFound } from "../../../api/not-found";
import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { isOn } from "../../../flags/is-on";
import { readArgument } from "../../../flags/read-argument";
import { readFilledText } from "../../../flags/read-filled-text";
import { readText } from "../../../flags/read-text";
import { requireText } from "../../../flags/require-text";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { readSubject } from "../../../teams/read-subject";
import type { Command, Context } from "../../../types";

const WHO = "Give --agent, --team, --user or --workspace (one of them)";

type Receiver = { subjectType: string; subjectId: string };

function checkReceiver(context: Context): void {
  const named = ["agent", "team", "user"].filter((name) => readText(context, name) !== undefined);
  if (named.length + (isOn(context, "workspace") ? 1 : 0) === 1) return;
  throw usageError(WHO);
}

/** Finds a person by id (us_…) or by email, among the people the database can be shared with. */
async function findPersonId(context: Context, person: string): Promise<string> {
  if (!person.includes("@")) return person;
  const path = { id: readArgument(context, 0) };
  const { people } = await request(context, "GET /v1/databases/{id}/candidates", { path });
  const email = person.trim().toLowerCase();
  const found = people.find((candidate) => candidate.email.toLowerCase() === email);
  if (found) return found.id;
  throw notFound(
    `No person "${person}" to share with. People must be members of this workspace who have signed in to AgenticID (see \`databases candidates\`)`,
  );
}

async function readReceiver(context: Context): Promise<Receiver> {
  const subject = await readSubject(context);
  if (subject) return subject;
  const person = readFilledText(context, "user");
  if (person !== undefined) {
    return { subjectType: "user", subjectId: await findPersonId(context, person) };
  }
  if (!isOn(context, "workspace")) throw usageError(WHO);
  const path = { id: readArgument(context, 0) };
  const { workspace } = await request(context, "GET /v1/databases/{id}/candidates", { path });
  return { subjectType: "workspace", subjectId: workspace.id };
}

/** `agenticid databases grants grant`. */
export const databasesGrantsGrant: Command = {
  path: ["databases", "grants", "grant"],
  summary:
    "Give an agent, an agent team, a person or the whole workspace a role (viewer, commenter, editor or owner) on a database (Owner)",
  example: [
    "agenticid databases grants grant dbs_abc123 --agent ada --role editor",
    "agenticid databases grants grant dbs_abc123 --team Finance --role viewer",
    "# All Agents: every active agent",
    'agenticid databases grants grant dbs_abc123 --team "All Agents" --role viewer',
    "# A person: they use the console, whatever agent they act as (they must be workspace members who have signed in)",
    "agenticid databases grants grant dbs_abc123 --user ada@example.com --role commenter",
    "# The whole workspace: every agent and every member",
    "agenticid databases grants grant dbs_abc123 --workspace --role viewer",
  ].join("\n"),
  positionals: [DATABASE_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "The agent: id (ag_…) or slug" },
    {
      name: "team",
      type: "string",
      description: "The agent team: id (tm_…) or exact name (All Agents grants every active agent)",
    },
    {
      name: "user",
      type: "string",
      description:
        "A person of the workspace: id (us_…, see `databases candidates`) or email; they must be a workspace member who has signed in",
    },
    {
      name: "workspace",
      type: "boolean",
      description: "The whole workspace: every agent and every member",
    },
    { name: "role", type: "string", description: "viewer, commenter, editor or owner" },
  ],
  auth: true,
  run: async (context) => {
    checkReceiver(context);
    const role = requireText(context, "role");
    const answer = await request(context, "POST /v1/databases/{id}/grants", {
      path: { id: readArgument(context, 0) },
      body: { ...(await readReceiver(context)), role },
    });
    const { grant } = answer;
    showAnswer(context, answer, () => `${grant.subject.name} is ${grant.role} (${grant.id})\n`);
  },
};
