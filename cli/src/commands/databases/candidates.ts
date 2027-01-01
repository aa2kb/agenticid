import type { OperationAnswer } from "../../api/operation-input";
import { request } from "../../api/request";
import { DATABASE_ARGUMENT } from "../../databases/database-arguments";
import { readArgument } from "../../flags/read-argument";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

type Candidates = OperationAnswer<"GET /v1/databases/{id}/candidates">;

function drawCandidates({ agents, teams, people, workspace }: Candidates): string[][] {
  return [
    ...agents.map(({ id, name, slug }) => [id, "agent", name, slug]),
    ...teams.map(({ id, name, label }) => [id, "team", name, label]),
    ...people.map(({ id, name, email }) => [id, "person", name, email]),
    [workspace.id, "workspace", workspace.name, "every agent and every member"],
  ];
}

/** `agenticid databases candidates`. */
export const databasesCandidates: Command = {
  path: ["databases", "candidates"],
  summary:
    "List the agents, agent teams, people and the workspace you can give a role on this database (Owner)",
  example: "agenticid databases candidates dbs_abc123",
  positionals: [DATABASE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/databases/{id}/candidates", { path });
    showAnswer(context, answer, () =>
      drawTable(drawCandidates(answer), ["ID", "TYPE", "NAME", "DETAIL"]),
    );
  },
};
