import { request } from "../../api/request";
import { readText } from "../../flags/read-text";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid repos list`. */
export const reposList: Command = {
  path: ["repos", "list"],
  summary: "List your Git repositories and those shared with you",
  example: "agenticid repos list --scope shared",
  positionals: [],
  flags: [{ name: "scope", type: "string", description: "mine or shared (default: both)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos", {
      query: { scope: readText(context, "scope") },
    });
    showAnswer(context, answer, () =>
      drawList({
        rows: answer.repositories.map(({ id, name, role, owner }) => [id, name, role, owner.name]),
        header: ["ID", "NAME", "ROLE", "OWNER"],
        empty: "No repositories",
      }),
    );
  },
};
