import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases grants revoke`. */
export const databasesGrantsRevoke: Command = {
  path: ["databases", "grants", "revoke"],
  summary: "Take a grant away (Owner); the last Owner cannot be removed",
  example: "agenticid databases grants revoke dbs_abc123 dg_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    { name: "grant", description: "Grant id (dg_…)", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/databases/{id}/grants/{grantId}", {
      path: { id: readArgument(context, 0), grantId: readArgument(context, 1) },
    });
    showAnswer(context, answer, () => `Revoked ${answer.id}\n`);
  },
};
