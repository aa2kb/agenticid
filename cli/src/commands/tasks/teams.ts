import { request } from "../../api/request";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import type { Command } from "../../types";

/** `agenticid tasks teams`. */
export const tasksTeams: Command = {
  path: ["tasks", "teams"],
  summary: "List the teams you may share a new list with",
  example: "agenticid tasks teams",
  positionals: [],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/teams", { query: readOwner(context) });
    showAnswer(context, answer, () => {
      const rows = answer.teams.map((team) => [team.id, team.name, team.default ? "Default" : ""]);
      return drawList({ rows, header: ["ID", "NAME", ""], empty: "No teams" });
    });
  },
};
