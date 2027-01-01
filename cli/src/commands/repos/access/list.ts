import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { REPO_ARGUMENT } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

/** `agenticid repos access list`. */
export const reposAccessList: Command = {
  path: ["repos", "access", "list"],
  summary: "Who has access to a repository (owner)",
  example: "agenticid repos access list rp_abc123",
  positionals: [REPO_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/repos/{id}/access", { path });
    showAnswer(context, answer, () => {
      const list = drawList({
        rows: answer.access.map(({ id, subject, role }) => [id, subject.name, subject.type, role]),
        header: ["GRANT", "NAME", "TYPE", "ROLE"],
        empty: "Not shared",
      });
      return `Owner ${answer.owner.name}\n${list}`;
    });
  },
};
