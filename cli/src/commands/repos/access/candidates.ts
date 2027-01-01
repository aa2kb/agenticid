import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

/** `agenticid repos access candidates`. */
export const reposAccessCandidates: Command = {
  path: ["repos", "access", "candidates"],
  summary: "The agents, teams and people a repository can be shared with (owner)",
  example: "agenticid repos access candidates rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/access/candidates", { path });
    showAnswer(context, answer, () => {
      const rows = [
        ...answer.agents.map(({ id, name }) => ["agent", id, name]),
        ...answer.teams.map(({ id, name }) => ["team", id, name]),
        ...answer.people.map(({ id, name, email }) => ["user", id, `${name} <${email}>`]),
      ];
      return drawList({ rows, header: ["TYPE", "ID", "NAME"], empty: "Nobody to share with" });
    });
  },
};
