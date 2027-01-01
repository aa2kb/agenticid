import type { DatabaseNavigation } from "@/lib/api/operations";

import { request } from "../../api/request";
import { CURSOR_FLAG } from "../../flags/page-flags";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

type Shown = DatabaseNavigation["databases"][number];

function drawTables({ id, state, tables }: Shown): string[][] {
  if (tables.length === 0) return [[id, state, "", ""]];
  return tables.map(({ key, label }) => [id, state, key, label]);
}

/** `agenticid databases navigation`. */
export const databasesNavigation: Command = {
  path: ["databases", "navigation"],
  summary: "List active table keys and labels across visible databases",
  example: "agenticid databases navigation --limit 25",
  positionals: [],
  flags: [
    {
      name: "database",
      type: "string",
      description: "Retry one database by id, without a cursor",
    },
    {
      name: "limit",
      type: "number",
      description: "Databases per page (default 25, at most 100)",
    },
    CURSOR_FLAG,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases/navigation", {
      query: { databaseId: readText(context, "database"), ...readPage(context) },
    });
    showAnswer(context, answer, () => {
      const rows = answer.databases.flatMap((database) => drawTables(database));
      const header = ["Database", "State", "Table", "Label"];
      return drawList({ rows, header, empty: "No databases" }) + describeNextPage(answer);
    });
  },
};
