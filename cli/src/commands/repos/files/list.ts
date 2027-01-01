import type { RepositoryFiles } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readText } from "../../../flags/read-text";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { clipFirstLine } from "../../../repos/clip-first-line";
import { REPO_ARGUMENT, VERSION_FLAG } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

type Entry = RepositoryFiles["entries"][number];

function drawEntry({ name, type, lastCommit }: Entry): string[] {
  const title = type === "folder" ? `${name}/` : name;
  return [title, lastCommit === null ? "" : clipFirstLine(lastCommit.message)];
}

/** `agenticid repos files list`. */
export const reposFilesList: Command = {
  path: ["repos", "files", "list"],
  summary: "List the files of a folder, at a branch or commit (Read)",
  example: "agenticid repos files list rp_abc123 --path src",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    { name: "path", type: "string", description: "A folder (default: the root)" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/files", {
      path: { id: readArgument(context, 0) },
      query: { ref: readText(context, "ref"), path: readText(context, "path") },
    });
    showAnswer(context, answer, () => {
      const rows = answer.entries.map((entry) => drawEntry(entry));
      const empty = answer.commit ? "No files" : "This repository is empty";
      return drawList({ rows, header: ["NAME", "LAST COMMIT"], empty });
    });
  },
};
