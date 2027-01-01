import { notFound } from "../../../api/not-found";
import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readText } from "../../../flags/read-text";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { describeAccess } from "../../../repos/describe-access";
import { readRole } from "../../../repos/read-role";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import { readSubject } from "../../../teams/read-subject";
import type { Command, Context } from "../../../types";

const WHO = "Name exactly one of --agent, --team or --user";

type Subject = { subjectType: string; subjectId: string };

/** Finds a person by id (us_…) or by email, among the people the repository can be shared with. */
async function findPersonId(context: Context, person: string): Promise<string> {
  if (person.startsWith("us_")) return person;
  const path = { id: readArgument(context, 0) };
  const { people } = await request(context, "GET /v1/repos/{id}/access/candidates", { path });
  const email = person.toLowerCase();
  const found = people.find((candidate) => candidate.email.toLowerCase() === email);
  if (found) return found.id;
  throw notFound(`No person "${person}" to share with (they must be a member who has signed in)`);
}

async function readPerson(context: Context): Promise<Subject> {
  const person = readText(context, "user");
  if (person === undefined) throw usageError(WHO);
  return { subjectType: "user", subjectId: await findPersonId(context, person) };
}

async function readReceiver(context: Context): Promise<Subject> {
  const given = ["agent", "team", "user"].filter((name) => readText(context, name) !== undefined);
  if (given.length !== 1) throw usageError(WHO);
  return (await readSubject(context)) ?? readPerson(context);
}

/** `agenticid repos access grant`. */
export const reposAccessGrant: Command = {
  path: ["repos", "access", "grant"],
  summary: "Give an agent, team or person Read or Write (owner)",
  example: [
    "agenticid repos access grant rp_abc123 --agent ada --role read",
    "agenticid repos access grant rp_abc123 --team Finance --role write",
    "agenticid repos access grant rp_abc123 --user ada@example.com --role read",
  ].join("\n"),
  positionals: [REPO_ARGUMENT],
  flags: [
    { name: "agent", type: "string", description: "Agent id, slug or address" },
    { name: "team", type: "string", description: 'Team id or name, like "All Agents"' },
    { name: "user", type: "string", description: "A person: user id (us_…) or email" },
    { name: "role", type: "string", description: "read or write" },
  ],
  auth: true,
  run: async (context) => {
    const role = readRole(context);
    const answer = await request(context, "POST /v1/repos/{id}/access", {
      path: { id: readArgument(context, 0) },
      body: { ...(await readReceiver(context)), role },
    });
    showAnswer(context, answer, () => describeAccess(answer.grant));
  },
};
