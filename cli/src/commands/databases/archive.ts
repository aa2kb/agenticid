import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases archive`. */
export const databasesArchive: Command = {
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
    showAnswer(context, answer, () => `Archived ${name} (${id})\n`);
  },
};
