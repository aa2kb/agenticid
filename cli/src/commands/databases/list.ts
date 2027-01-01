import type { Database } from "@/lib/api/operations";

import { request } from "../../api/request";
import { writeScope } from "../../databases/write-scope";
import { isOn } from "../../flags/is-on";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

function drawDatabase(database: Database): string[] {
  const { id, name, role, storage, status } = database;
  return [id, name, writeScope(database), role, storage, status];
}

/** `agenticid databases list`. */
export const databasesList: Command = {
  path: ["databases", "list"],
  summary: "List the databases you can open, with your role on each",
  example: "agenticid databases list",
  positionals: [],
  flags: [{ name: "archived", type: "boolean", description: "List archived databases instead" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/databases", {
      query: { archived: isOn(context, "archived") ? "true" : undefined },
    });
    showAnswer(context, answer, () => {
      const rows = answer.databases.map((database) => drawDatabase(database));
      const header = ["ID", "NAME", "SCOPE", "YOUR ROLE", "STORAGE", "STATUS"];
      return drawList({ rows, header, empty: "No databases" });
    });
  },
};
