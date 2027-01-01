import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases grants update`. */
export const databasesGrantsUpdate: Command = {
  path: ["databases", "grants", "update"],
  summary: "Change the role of a grant (Owner); the last Owner cannot be demoted",
  example: "agenticid databases grants update dbs_abc123 dg_abc123 --role viewer",
  positionals: [
    DATABASE_ARGUMENT,
    {
      name: "grant",
      description: "Grant id (dg_…, see `databases grants list`)",
      required: true,
    },
  ],
  flags: [{ name: "role", type: "string", description: "viewer, commenter, editor or owner" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}/grants/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) },
      body: { role: requireText(context, "role") },
    });
    const { subject, role } = answer.grant;
    showAnswer(context, answer, () => `${subject.name} is now ${role}\n`);
  },
};
