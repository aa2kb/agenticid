import type { RepositoryCommit } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readNumber } from "../../../flags/read-number";
import { readText } from "../../../flags/read-text";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { writeDate } from "../../../output/write-date";
import { clipFirstLine } from "../../../repos/clip-first-line";
import { LIMIT_FLAG, REPO_ARGUMENT, VERSION_FLAG } from "../../../repos/repository-arguments";
import type { Command } from "../../../types";

const SHORT_ID = 7;

function drawCommit({ sha, author, authoredAt, message }: NonNullable<RepositoryCommit>): string[] {
  return [sha.slice(0, SHORT_ID), author.name, writeDate(authoredAt), clipFirstLine(message)];
}

/** `agenticid repos commits list`. */
export const reposCommitsList: Command = {
  path: ["repos", "commits", "list"],
  summary: "List commits, newest first (Read)",
  example: "agenticid repos commits list rp_abc123 --ref main --limit 20",
  positionals: [REPO_ARGUMENT],
  flags: [
    VERSION_FLAG,
    LIMIT_FLAG,
    {
      name: "offset",
      type: "number",
      description: "Skip this many (the `next` value of the previous page)",
    },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/repos/{id}/commits", {
      path: { id: readArgument(context, 0) },
      query: {
        ref: readText(context, "ref"),
        limit: readNumber(context, "limit"),
        offset: readNumber(context, "offset"),
      },
    });
    showAnswer(context, answer, () => {
      const commits = answer.commits.filter((commit) => commit !== null);
      const rows = commits.map((commit) => drawCommit(commit));
      const header = ["COMMIT", "AUTHOR", "WHEN", "MESSAGE"];
      const more = answer.next === null ? "" : `More: --offset ${answer.next}\n`;
      return drawList({ rows, header, empty: "No commits yet" }) + more;
    });
  },
};
