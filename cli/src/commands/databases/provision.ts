import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid databases provision`. */
export const databasesProvision: Command = {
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
    showAnswer(context, answer, () => `${name} storage: ${storage}\n`);
  },
};
